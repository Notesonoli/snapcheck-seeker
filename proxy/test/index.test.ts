import { afterEach, describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import worker, { isValidSolanaAddress, type ProxyEnv } from '../src/index.ts';

const baseEnv: ProxyEnv = {
  ALLOWED_NETWORK: 'solana',
  COINGECKO_API_KEY: 'test-key-not-real',
};

describe('snapcheck-proxy', () => {
  afterEach(() => {
    mock.restoreAll();
  });

  it('validates Base58 Solana addresses', () => {
    assert.equal(isValidSolanaAddress('So11111111111111111111111111111111111111112'), true);
    assert.equal(isValidSolanaAddress('EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'), true);
    assert.equal(isValidSolanaAddress('0x1234567890abcdef'), false);
    assert.equal(isValidSolanaAddress('too-short'), false);
    assert.equal(isValidSolanaAddress('invalid0OIlchars111111111111111111111111111'), false);
  });

  it('returns health status with CORS headers', async () => {
    const req = new Request('https://proxy.example/api/health');
    const res = await worker.fetch(req, baseEnv);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('Access-Control-Allow-Origin'), '*');
    const json = (await res.json()) as { ok: boolean; attribution: string; rpcEnabled: boolean };
    assert.equal(json.ok, true);
    assert.equal(json.rpcEnabled, true);
    assert.match(json.attribution, /CoinGecko/);
  });

  it('returns 400 on invalid token address', async () => {
    const req = new Request('https://proxy.example/api/solana/token/not-a-valid-address');
    const res = await worker.fetch(req, baseEnv);
    assert.equal(res.status, 400);
  });

  it('returns 503 when COINGECKO_API_KEY is missing', async () => {
    const req = new Request('https://proxy.example/api/solana/trending');
    const res = await worker.fetch(req, { ALLOWED_NETWORK: 'solana' });
    assert.equal(res.status, 503);
  });

  it('forwards x-cg-pro-api-key header to CoinGecko for token lookup', async () => {
    const mockFetch = mock.method(globalThis, 'fetch', async () =>
      new Response(JSON.stringify({ data: { id: 'solana_So111' }, included: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    const mint = 'So11111111111111111111111111111111111111112';
    const req = new Request(`https://proxy.example/api/solana/token/${mint}`);
    const res = await worker.fetch(req, baseEnv);

    assert.equal(res.status, 200);
    assert.equal(mockFetch.mock.callCount(), 1);
    const [calledUrl, calledInit] = mockFetch.mock.calls[0].arguments;
    assert.equal(
      String(calledUrl),
      `https://pro-api.coingecko.com/api/v3/onchain/networks/solana/tokens/${mint}?include=top_pools`
    );
    assert.equal(
      (calledInit?.headers as Record<string, string>)['x-cg-pro-api-key'],
      'test-key-not-real'
    );
  });

  it('validates multi-tokens query parameter', async () => {
    const badReq = new Request('https://proxy.example/api/solana/multi-tokens?addresses=bad');
    const badRes = await worker.fetch(badReq, baseEnv);
    assert.equal(badRes.status, 400);

    const mockFetch = mock.method(globalThis, 'fetch', async () =>
      new Response(JSON.stringify({ data: [], included: [] }), { status: 200 })
    );
    const mint1 = 'So11111111111111111111111111111111111111112';
    const mint2 = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
    const okReq = new Request(
      `https://proxy.example/api/solana/multi-tokens?addresses=${mint1},${mint2}`
    );
    const okRes = await worker.fetch(okReq, baseEnv);
    assert.equal(okRes.status, 200);
    assert.equal(mockFetch.mock.callCount(), 1);
  });

  it('forwards allowed Solana RPC methods and falls back on 429', async () => {
    let callNum = 0;
    const mockFetch = mock.method(globalThis, 'fetch', async () => {
      callNum += 1;
      if (callNum === 1) {
        return new Response('rate limited', { status: 429 });
      }
      return new Response(JSON.stringify({ jsonrpc: '2.0', result: { value: 12345 }, id: 1 }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    const req = new Request('https://proxy.example/api/solana/rpc/devnet', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getBalance', params: ['So111'] }),
    });
    const res = await worker.fetch(req, baseEnv);
    assert.equal(res.status, 200);
    assert.equal(mockFetch.mock.callCount(), 2);
    const json = (await res.json()) as { result: { value: number } };
    assert.equal(json.result.value, 12345);
  });

  it('rejects disallowed Solana RPC methods with 403', async () => {
    const req = new Request('https://proxy.example/api/solana/rpc/devnet', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'requestAirdrop', params: [] }),
    });
    const res = await worker.fetch(req, baseEnv);
    assert.equal(res.status, 403);
  });

  it('serves Android assetlinks.json and PNG icon for MWA verification', async () => {
    const alReq = new Request('https://proxy.example/.well-known/assetlinks.json');
    const alRes = await worker.fetch(alReq, baseEnv);
    assert.equal(alRes.status, 200);
    const alJson = (await alRes.json()) as Array<{
      relation: string[];
      target: { package_name: string; sha256_cert_fingerprints: string[] };
    }>;
    assert.equal(alJson[0].target.package_name, 'com.snapcheck.seeker');
    assert.ok(alJson[0].relation.includes('delegate_permission/common.handle_all_urls'));

    const iconReq = new Request('https://proxy.example/icon.png');
    const iconRes = await worker.fetch(iconReq, baseEnv);
    assert.equal(iconRes.status, 200);
    assert.equal(iconRes.headers.get('Content-Type'), 'image/png');
  });
});
