export interface ProxyEnv {
  ALLOWED_NETWORK: string;
  COINGECKO_API_KEY?: string;
}

const COINGECKO_BASE_URL = 'https://pro-api.coingecko.com/api/v3';
const SOLANA_ADDRESS_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const MAX_MULTI_ADDRESSES = 30;
const CACHE_TTL_SECONDS = 45;

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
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

    if (request.method !== 'GET') {
      return jsonResponse({ error: 'Method not allowed. Use GET.' }, 405);
    }

    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';

    if (path === '/api/health') {
      return jsonResponse({
        ok: true,
        service: 'snapcheck-proxy',
        network: env.ALLOWED_NETWORK || 'solana',
        configured: Boolean(env.COINGECKO_API_KEY),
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
        ],
      },
      404
    );
  },
};
