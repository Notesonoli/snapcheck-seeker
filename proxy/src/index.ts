export interface ProxyEnv {
  ALLOWED_NETWORK: string;
  COINGECKO_API_KEY?: string;
  ASSETLINKS_SHA256?: string;
}

const DEFAULT_ASSETLINKS_SHA256 =
  'FA:C6:17:45:DC:09:03:78:6F:B9:ED:E6:2A:96:2B:39:9F:73:48:F0:BB:6F:89:9B:83:32:66:75:91:03:3B:9C';
const ICON_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAYAAACqaXHeAAACHklEQVR4nO3b2ysEURwHcO9TnvZfkCRJkqQkSZIkKUkb2ja0beSW3NrQppSUSCkJLSLZViKRS+63XFptNpGIRPgHfp6m9oF1zuzM/M7MOQ/f19nf91Nbs+f8NkqKtgDPicIeADsCAHsA7AgA7AGwIwCwB8AOCkDh5C4Uje9D8dgBlIweQenICZQNn4J18NycALkLG5A3twn5M9tQ4NkJC1A+cAGV/Zdg67sGe6/fuABZy6uQ7VuDHO96RABV7huo6Q6Aw3VrDICMtWXIXF3RBMDZEYTatjt2AdI3lnQBqG+5ZwsgdccLaVs+XQEamx6gueERHyBlbxEVoKXuCQ8g+XCBCYBW57P+AEnH80wBtDte9ANIPJuLCCDcsyMB6Kx+ZRdAyecwCZBwMUsFoPQrFhoaAJf9TTuA+KtpKgA1ysuhAeiyveMDqFleDipAnN9DDKBFeTmkAD0VHzgAWpaXwyyAHuXl6AoQG5hSFcDyNfRn1ARwWz/1A1CjPC2C4QBIytMgGAqApjwpgi4AMcGJfwG0KE+K8B9Ab9m3ABAAAkAACAABoBRA4v09QC0AWgSS5xkOgBSB9FlMAZj616DE+3kAKQD3J0KmPhOUeD8VpgUw5b2AxPvNkByu7waVApjqdljifT9ADksASjuIHaFIASTet8RCw+2eYGi43hQNDbe7wr+Fy23xcOHu/wIsRwBgD4AdAYA9AHYEAPYA2PkBRtmMj/f0NFEAAAAASUVORK5CYII=';

const COINGECKO_BASE_URL = 'https://pro-api.coingecko.com/api/v3';
const SOLANA_ADDRESS_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const MAX_MULTI_ADDRESSES = 30;
const CACHE_TTL_SECONDS = 45;

const RPC_UPSTREAMS: Record<'devnet' | 'mainnet-beta', string[]> = {
  devnet: [
    'https://solana-devnet.api.onfinality.io/public',
    'https://api.devnet.solana.com',
  ],
  'mainnet-beta': [
    'https://solana-rpc.publicnode.com',
    'https://api.mainnet-beta.solana.com',
  ],
};

const ALLOWED_RPC_METHODS = new Set([
  'getBalance',
  'getParsedTokenAccountsByOwner',
  'getLatestBlockhash',
  'getAccountInfo',
  'getSlot',
  'getSignatureStatuses',
  'sendTransaction',
  'simulateTransaction',
  'getFeeForMessage',
  'getMinimumBalanceForRentExemption',
]);

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

export function isValidSolanaAddress(value: string): boolean {
  return SOLANA_ADDRESS_RE.test(value.trim());
}

function jsonResponse(
  body: unknown,
  status = 200,
  extraHeaders: Record<string, string> = {}
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...CORS_HEADERS,
      ...extraHeaders,
    },
  });
}

function logEvent(level: 'info' | 'warn' | 'error', event: string, meta: Record<string, unknown>) {
  console.log(
    JSON.stringify({
      ts: new Date().toISOString(),
      level,
      event,
      ...meta,
    })
  );
}

async function handleSolanaRpc(
  cluster: 'devnet' | 'mainnet-beta',
  request: Request
): Promise<Response> {
  const rawBody = await request.text();
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    return jsonResponse({ error: 'Invalid JSON-RPC request body.' }, 400);
  }

  const calls = Array.isArray(parsed) ? parsed : [parsed];
  if (calls.length === 0 || calls.length > 10) {
    return jsonResponse({ error: 'Invalid JSON-RPC batch size.' }, 400);
  }

  for (const call of calls) {
    if (
      !call ||
      typeof call !== 'object' ||
      (call as { jsonrpc?: string }).jsonrpc !== '2.0' ||
      typeof (call as { method?: unknown }).method !== 'string'
    ) {
      return jsonResponse({ error: 'Malformed JSON-RPC 2.0 payload.' }, 400);
    }
    const method = (call as { method: string }).method;
    if (!ALLOWED_RPC_METHODS.has(method)) {
      return jsonResponse({ error: `RPC method not permitted: ${method}` }, 403);
    }
  }

  const endpoints = RPC_UPSTREAMS[cluster];
  let lastErrorStatus = 502;
  let lastErrorText = 'All upstream Solana RPC endpoints failed.';

  for (const endpoint of endpoints) {
    try {
      const upstreamRes = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: rawBody,
      });

      if (upstreamRes.ok) {
        const text = await upstreamRes.text();
        try {
          const parsedRes = JSON.parse(text) as { error?: { code?: number } };
          if (
            !Array.isArray(parsedRes) &&
            (parsedRes?.error?.code === -32000 || parsedRes?.error?.code === -32429)
          ) {
            lastErrorStatus = 429;
            lastErrorText = text;
            logEvent('warn', 'rpc_json_fallback', {
              cluster,
              endpoint,
              code: parsedRes.error.code,
            });
            continue;
          }
        } catch {
          // Non-JSON text handled below
        }
        logEvent('info', 'rpc_ok', { cluster, endpoint });
        return new Response(text, {
          status: 200,
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            ...CORS_HEADERS,
          },
        });
      }

      lastErrorStatus = upstreamRes.status;
      lastErrorText = await upstreamRes.text();
      logEvent('warn', 'rpc_fallback', {
        cluster,
        endpoint,
        status: upstreamRes.status,
      });

      if (upstreamRes.status !== 403 && upstreamRes.status !== 429 && upstreamRes.status < 500) {
        break;
      }
    } catch (err) {
      logEvent('warn', 'rpc_network_error', {
        cluster,
        endpoint,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  return jsonResponse(
    { error: 'Solana RPC upstream error.', status: lastErrorStatus, details: lastErrorText },
    502
  );
}

async function fetchCoinGecko(
  upstreamPath: string,
  env: ProxyEnv,
  request: Request,
  ctx?: ExecutionContext,
  ttlSeconds = CACHE_TTL_SECONDS
): Promise<Response> {
  if (!env.COINGECKO_API_KEY) {
    logEvent('warn', 'missing_api_key', { path: upstreamPath });
    return jsonResponse(
      {
        error: 'COINGECKO_API_KEY is not configured on the proxy.',
        hint: 'Run `npx wrangler secret put COINGECKO_API_KEY` in proxy/.',
      },
      503
    );
  }

  const network = env.ALLOWED_NETWORK || 'solana';
  if (network !== 'solana') {
    return jsonResponse({ error: 'Unsupported network configuration.' }, 400);
  }

  const cache = typeof caches !== 'undefined' ? caches.default : undefined;
  const cacheKey = new Request(request.url, { method: 'GET' });
  if (cache) {
    const cached = await cache.match(cacheKey);
    if (cached) {
      logEvent('info', 'cache_hit', { path: upstreamPath });
      return cached;
    }
  }

  const upstreamUrl = `${COINGECKO_BASE_URL}${upstreamPath}`;
  const upstreamRes = await fetch(upstreamUrl, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
      'x-cg-pro-api-key': env.COINGECKO_API_KEY,
    },
  });

  const rawText = await upstreamRes.text();
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    parsed = { error: 'Invalid JSON returned from CoinGecko upstream.' };
  }

  if (!upstreamRes.ok) {
    logEvent('error', 'upstream_error', {
      path: upstreamPath,
      status: upstreamRes.status,
    });
    return jsonResponse(
      {
        error: 'CoinGecko upstream request failed.',
        status: upstreamRes.status,
        details: parsed,
      },
      upstreamRes.status >= 500 ? 502 : upstreamRes.status
    );
  }

  const response = jsonResponse(parsed, 200, {
    'Cache-Control': `public, max-age=${ttlSeconds}`,
    'X-Data-Attribution': 'Data provided by CoinGecko',
  });

  if (cache) {
    const cachePromise = cache.put(cacheKey, response.clone());
    if (ctx) {
      ctx.waitUntil(cachePromise);
    } else {
      await cachePromise;
    }
  }

  logEvent('info', 'upstream_ok', { path: upstreamPath });
  return response;
}

export default {
  async fetch(request: Request, env: ProxyEnv, ctx?: ExecutionContext): Promise<Response> {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';

    if (request.method === 'POST') {
      if (path === '/api/solana/rpc/devnet') {
        return handleSolanaRpc('devnet', request);
      }
      if (path === '/api/solana/rpc/mainnet-beta') {
        return handleSolanaRpc('mainnet-beta', request);
      }
      return jsonResponse({ error: 'POST endpoint not found.' }, 404);
    }

    if (request.method !== 'GET') {
      return jsonResponse({ error: 'Method not allowed. Use GET or POST.' }, 405);
    }

    if (path === '/.well-known/assetlinks.json') {
      const fingerprints = (env.ASSETLINKS_SHA256 || DEFAULT_ASSETLINKS_SHA256)
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      return jsonResponse(
        [
          {
            relation: ['delegate_permission/common.handle_all_urls'],
            target: {
              namespace: 'android_app',
              package_name: 'com.snapcheck.seeker',
              sha256_cert_fingerprints: fingerprints,
            },
          },
        ],
        200,
        { 'Cache-Control': 'public, max-age=300' }
      );
    }

    if (path === '/icon.png' || path === '/favicon.ico') {
      const binary = atob(ICON_PNG_BASE64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      return new Response(bytes, {
        status: 200,
        headers: {
          'Content-Type': 'image/png',
          'Cache-Control': 'public, max-age=86400',
          ...CORS_HEADERS,
        },
      });
    }

    if (path === '/api/health') {
      return jsonResponse({
        ok: true,
        service: 'snapcheck-proxy',
        network: env.ALLOWED_NETWORK || 'solana',
        configured: Boolean(env.COINGECKO_API_KEY),
        rpcEnabled: true,
        attribution: 'Data provided by CoinGecko',
      });
    }

    if (path === '/api/solana/trending') {
      return fetchCoinGecko(
        '/onchain/networks/solana/trending_pools?include=base_token,quote_token,dex',
        env,
        request,
        ctx,
        45
      );
    }

    if (path === '/api/solana/new-pools') {
      return fetchCoinGecko(
        '/onchain/networks/solana/new_pools?include=base_token,quote_token,dex',
        env,
        request,
        ctx,
        30
      );
    }

    if (path.startsWith('/api/solana/token/')) {
      const address = path.slice('/api/solana/token/'.length).trim();
      if (!isValidSolanaAddress(address)) {
        return jsonResponse(
          { error: 'Invalid Solana token address. Expected Base58 public key.' },
          400
        );
      }
      return fetchCoinGecko(
        `/onchain/networks/solana/tokens/${encodeURIComponent(address)}?include=top_pools`,
        env,
        request,
        ctx,
        45
      );
    }

    if (path === '/api/solana/multi-tokens') {
      const rawAddresses = url.searchParams.get('addresses') || '';
      const addresses = rawAddresses
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      if (addresses.length === 0 || addresses.length > MAX_MULTI_ADDRESSES) {
        return jsonResponse(
          { error: `Provide between 1 and ${MAX_MULTI_ADDRESSES} comma-separated Solana addresses.` },
          400
        );
      }

      const invalid = addresses.find((addr) => !isValidSolanaAddress(addr));
      if (invalid) {
        return jsonResponse({ error: `Invalid Solana address: ${invalid}` }, 400);
      }

      const joined = addresses.map((a) => encodeURIComponent(a)).join(',');
      return fetchCoinGecko(
        `/onchain/networks/solana/tokens/multi/${joined}?include=top_pools`,
        env,
        request,
        ctx,
        45
      );
    }

    return jsonResponse(
      {
        error: 'Not found',
        endpoints: [
          '/api/health',
          '/api/solana/token/:address',
          '/api/solana/trending',
          '/api/solana/new-pools',
          '/api/solana/multi-tokens?addresses=...',
          'POST /api/solana/rpc/devnet',
          'POST /api/solana/rpc/mainnet-beta',
        ],
      },
      404
    );
  },
};
