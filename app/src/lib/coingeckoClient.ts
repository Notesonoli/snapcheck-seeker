import { evaluateTokenRisk, type RiskReport, type TokenPoolMetrics } from './riskEngine';

export interface AnalyzedToken {
  metrics: TokenPoolMetrics;
  risk: RiskReport;
  imageUrl?: string;
  coingeckoCoinId?: string;
}

export interface PoolRadarItem {
  poolAddress: string;
  poolName: string;
  baseTokenAddress: string;
  metrics: TokenPoolMetrics;
  risk: RiskReport;
}

const DEFAULT_PROXY_URL = 'https://snapcheck-proxy.nightshift-oli.workers.dev';
const GECKOTERMINAL_FALLBACK_URL = 'https://api.geckoterminal.com/api/v2';

export function getProxyBaseUrl(): string {
  const configured = process.env.EXPO_PUBLIC_PROXY_URL?.trim();
  return (configured || DEFAULT_PROXY_URL).replace(/\/+$/, '');
}

function toNumber(val: unknown): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string') {
    const parsed = Number(val);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

interface RawPool {
  id: string;
  type: string;
  attributes?: {
    address?: string;
    name?: string;
    base_token_price_usd?: string;
    fdv_usd?: string;
    reserve_in_usd?: string;
    volume_usd?: { h24?: string };
    price_change_percentage?: { h24?: string };
    transactions?: { h24?: { buys?: number; sells?: number } };
  };
  relationships?: {
    dex?: { data?: { id?: string } };
    base_token?: { data?: { id?: string } };
  };
}

interface RawToken {
  id: string;
  type: string;
  attributes?: {
    address?: string;
    name?: string;
    symbol?: string;
    image_url?: string;
    coingecko_coin_id?: string;
    price_usd?: string;
    fdv_usd?: string;
    total_reserve_in_usd?: string;
    volume_usd?: { h24?: string };
  };
  relationships?: {
    top_pools?: { data?: Array<{ id: string }> };
  };
}

function normalizeTokenAndPools(token: RawToken, included: RawPool[] = []): AnalyzedToken {
  const attrs = token.attributes ?? {};
  const poolMap = new Map(included.filter((i) => i.type === 'pool').map((p) => [p.id, p]));
  const topPoolIds = token.relationships?.top_pools?.data?.map((d) => d.id) ?? [];
  const pools = topPoolIds
    .map((id) => poolMap.get(id))
    .filter((p): p is RawPool => Boolean(p));

  const primaryPool = pools[0] ?? included.find((i) => i.type === 'pool');
  const poolAttrs = primaryPool?.attributes;

  const reserveUsd =
    toNumber(poolAttrs?.reserve_in_usd) || toNumber(attrs.total_reserve_in_usd);
  const priceUsd = toNumber(attrs.price_usd) || toNumber(poolAttrs?.base_token_price_usd);
  const fdvUsd = toNumber(attrs.fdv_usd) || toNumber(poolAttrs?.fdv_usd);
  const volume24hUsd =
    toNumber(attrs.volume_usd?.h24) || toNumber(poolAttrs?.volume_usd?.h24);
  const priceChange24hPct = toNumber(poolAttrs?.price_change_percentage?.h24);
  const buys24h = toNumber(poolAttrs?.transactions?.h24?.buys);
  const sells24h = toNumber(poolAttrs?.transactions?.h24?.sells);
  const dexName = primaryPool?.relationships?.dex?.data?.id || 'solana-dex';

  const metrics: TokenPoolMetrics = {
    address: attrs.address || token.id.replace(/^solana_/, ''),
    name: attrs.name || 'Unknown Token',
    symbol: attrs.symbol || 'TOKEN',
    priceUsd,
    fdvUsd,
    reserveUsd,
    volume24hUsd,
    priceChange24hPct,
    buys24h,
    sells24h,
    dexName,
    poolCount: pools.length > 0 ? pools.length : primaryPool ? 1 : 0,
  };

  return {
    metrics,
    risk: evaluateTokenRisk(metrics),
    imageUrl: attrs.image_url,
    coingeckoCoinId: attrs.coingecko_coin_id,
  };
}

async function fetchJsonWithRetry<T>(
  url: string,
  attempts = 2,
  timeoutMs = 10_000
): Promise<{ status: number; body: T & { error?: string } }> {
  let lastError: unknown;
  for (let i = 0; i < attempts; i++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      const body = (await res.json()) as T & { error?: string };
      if (res.ok) {
        return { status: res.status, body };
      }
      if (res.status < 500) {
        throw new Error(body?.error || `HTTP ${res.status}`);
      }
      lastError = new Error(body?.error || `HTTP ${res.status}`);
    } catch (err) {
      lastError = err;
      // Don't retry 4xx validation errors thrown above
      if (err instanceof Error && /^HTTP 4\d\d$/.test(err.message)) {
        throw err;
      }
    } finally {
      clearTimeout(timer);
    }
    if (i < attempts - 1) {
      await new Promise((r) => setTimeout(r, 450));
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Network request failed.');
}

async function fetchCoinGeckoWithFallback<T>(
  proxyPath: string,
  fallbackPath: string
): Promise<T> {
  try {
    const res = await fetchJsonWithRetry<T>(`${getProxyBaseUrl()}${proxyPath}`, 2, 10_000);
    return res.body;
  } catch (proxyErr) {
    // Only fail over on network / 5xx proxy errors; bubble 4xx validation errors
    if (proxyErr instanceof Error && /Invalid|Provide between/i.test(proxyErr.message)) {
      throw proxyErr;
    }
    const fallbackRes = await fetchJsonWithRetry<T>(
      `${GECKOTERMINAL_FALLBACK_URL}${fallbackPath}`,
      2,
      10_000
    );
    return fallbackRes.body;
  }
}

export async function fetchAnalyzedToken(address: string): Promise<AnalyzedToken> {
  const enc = encodeURIComponent(address);
  const payload = await fetchCoinGeckoWithFallback<{ data: RawToken; included?: RawPool[] }>(
    `/api/solana/token/${enc}`,
    `/networks/solana/tokens/${enc}?include=top_pools`
  );
  return normalizeTokenAndPools(payload.data, payload.included ?? []);
}

export async function fetchMultiTokens(addresses: string[]): Promise<Record<string, AnalyzedToken>> {
  if (addresses.length === 0) return {};
  const enc = encodeURIComponent(addresses.slice(0, 30).join(','));
  const payload = await fetchCoinGeckoWithFallback<{ data: RawToken[]; included?: RawPool[] }>(
    `/api/solana/multi-tokens?addresses=${enc}`,
    `/networks/solana/tokens/multi/${enc}?include=top_pools`
  );

  const out: Record<string, AnalyzedToken> = {};
  for (const token of payload.data ?? []) {
    const analyzed = normalizeTokenAndPools(token, payload.included ?? []);
    out[analyzed.metrics.address] = analyzed;
  }
  return out;
}

export async function fetchPoolRadar(feed: 'trending' | 'new-pools'): Promise<PoolRadarItem[]> {
  const proxyEndpoint = feed === 'trending' ? '/api/solana/trending' : '/api/solana/new-pools';
  const fallbackEndpoint =
    feed === 'trending'
      ? '/networks/solana/trending_pools?include=base_token,quote_token,dex'
      : '/networks/solana/new_pools?include=base_token,quote_token,dex';
  const payload = await fetchCoinGeckoWithFallback<{
    data: RawPool[];
    included?: Array<RawToken | { id: string; type: string; attributes?: { name?: string } }>;
  }>(proxyEndpoint, fallbackEndpoint);

  const tokenById = new Map<string, RawToken>();
  const dexById = new Map<string, string>();

  for (const item of payload.included ?? []) {
    if (item.type === 'token') {
      tokenById.set(item.id, item as RawToken);
    } else if (item.type === 'dex') {
      dexById.set(item.id, (item as { attributes?: { name?: string } }).attributes?.name || item.id);
    }
  }

  return (payload.data ?? []).map((pool) => {
    const attrs = pool.attributes ?? {};
    const baseTokenId = pool.relationships?.base_token?.data?.id || '';
    const baseToken = tokenById.get(baseTokenId);
    const baseAddress =
      baseToken?.attributes?.address || baseTokenId.replace(/^solana_/, '') || attrs.address || '';
    const dexId = pool.relationships?.dex?.data?.id || '';

    const metrics: TokenPoolMetrics = {
      address: baseAddress,
      name: baseToken?.attributes?.name || attrs.name?.split('/')[0]?.trim() || 'Solana Token',
      symbol: baseToken?.attributes?.symbol || attrs.name?.split('/')[0]?.trim() || 'POOL',
      priceUsd: toNumber(attrs.base_token_price_usd),
      fdvUsd: toNumber(attrs.fdv_usd),
      reserveUsd: toNumber(attrs.reserve_in_usd),
      volume24hUsd: toNumber(attrs.volume_usd?.h24),
      priceChange24hPct: toNumber(attrs.price_change_percentage?.h24),
      buys24h: toNumber(attrs.transactions?.h24?.buys),
      sells24h: toNumber(attrs.transactions?.h24?.sells),
      dexName: dexById.get(dexId) || dexId || 'Solana DEX',
      poolCount: 1,
    };

    return {
      poolAddress: attrs.address || pool.id,
      poolName: attrs.name || `${metrics.symbol} Pool`,
      baseTokenAddress: baseAddress,
      metrics,
      risk: evaluateTokenRisk(metrics),
    };
  });
}
