export type RadarRiskFilter = 'ALL' | 'SAFE' | 'CAUTION' | 'HIGH_RISK';
export type RadarSortKey = 'score' | 'liquidity' | 'volume' | 'change';

export interface FilterablePoolItem {
  poolAddress: string;
  poolName: string;
  baseTokenAddress: string;
  metrics: {
    name: string;
    symbol: string;
    dexName: string;
    reserveUsd: number;
    volume24hUsd: number;
    priceChange24hPct: number;
  };
  risk: {
    score: number;
    verdict: 'SAFE' | 'CAUTION' | 'HIGH_RISK';
  };
}

export interface RadarFilterOptions {
  query: string;
  riskFilter: RadarRiskFilter;
  sortBy: RadarSortKey;
}

export function filterAndSortPools<T extends FilterablePoolItem>(
  items: T[],
  options: RadarFilterOptions
): T[] {
  const q = options.query.trim().toLowerCase();

  const filtered = items.filter((item) => {
    if (options.riskFilter !== 'ALL' && item.risk.verdict !== options.riskFilter) {
      return false;
    }
    if (!q) return true;
    return (
      item.poolName.toLowerCase().includes(q) ||
      item.metrics.symbol.toLowerCase().includes(q) ||
      item.metrics.name.toLowerCase().includes(q) ||
      item.metrics.dexName.toLowerCase().includes(q) ||
      item.baseTokenAddress.toLowerCase().includes(q)
    );
  });

  return [...filtered].sort((a, b) => {
    switch (options.sortBy) {
      case 'score':
        return b.risk.score - a.risk.score;
      case 'liquidity':
        return b.metrics.reserveUsd - a.metrics.reserveUsd;
      case 'volume':
        return b.metrics.volume24hUsd - a.metrics.volume24hUsd;
      case 'change':
        return b.metrics.priceChange24hPct - a.metrics.priceChange24hPct;
    }
  });
}
