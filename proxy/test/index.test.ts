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
    const json = (await res.json()) as { ok: boolean; attribution: string };
    assert.equal(json.ok, true);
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
});
