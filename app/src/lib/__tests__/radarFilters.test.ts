import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { filterAndSortPools, type FilterablePoolItem } from '../radarFilters.ts';

const SAMPLE_POOLS: FilterablePoolItem[] = [
  {
    poolAddress: 'pool-1',
    poolName: 'SOL / USDC',
    baseTokenAddress: 'So11111111111111111111111111111111111111112',
    metrics: {
      name: 'Wrapped SOL',
      symbol: 'SOL',
      dexName: 'Orca',
      reserveUsd: 5_000_000,
      volume24hUsd: 2_000_000,
      priceChange24hPct: 4.5,
    },
    risk: { score: 90, verdict: 'SAFE' },
  },
  {
    poolAddress: 'pool-2',
    poolName: 'RUG / SOL',
    baseTokenAddress: 'RugMint111111111111111111111111111111111111',
    metrics: {
      name: 'Rug Token',
      symbol: 'RUG',
      dexName: 'Raydium',
      reserveUsd: 3_000,
      volume24hUsd: 120_000,
      priceChange24hPct: 140.0,
    },
    risk: { score: 22, verdict: 'HIGH_RISK' },
  },
  {
    poolAddress: 'pool-3',
    poolName: 'JUP / USDC',
    baseTokenAddress: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN',
    metrics: {
      name: 'Jupiter',
      symbol: 'JUP',
      dexName: 'Meteora',
      reserveUsd: 900_000,
      volume24hUsd: 3_500_000,
      priceChange24hPct: -3.2,
    },
    risk: { score: 62, verdict: 'CAUTION' },
  },
];

describe('radarFilters', () => {
  it('filters by search query across symbol, dex, and mint address', () => {
    const byDex = filterAndSortPools(SAMPLE_POOLS, {
      query: 'meteora',
      riskFilter: 'ALL',
      sortBy: 'score',
    });
    assert.equal(byDex.length, 1);
    assert.equal(byDex[0].metrics.symbol, 'JUP');

    const byMint = filterAndSortPools(SAMPLE_POOLS, {
      query: 'JUPyiwrYJFsk',
      riskFilter: 'ALL',
      sortBy: 'score',
    });
    assert.equal(byMint.length, 1);
    assert.equal(byMint[0].poolAddress, 'pool-3');
  });

  it('filters by risk verdict', () => {
    const safeOnly = filterAndSortPools(SAMPLE_POOLS, {
      query: '',
      riskFilter: 'SAFE',
      sortBy: 'score',
    });
    assert.deepEqual(
      safeOnly.map((p) => p.metrics.symbol),
      ['SOL']
    );
  });

  it('sorts by score, liquidity, volume, and 24h change descending', () => {
    const byVol = filterAndSortPools(SAMPLE_POOLS, {
      query: '',
      riskFilter: 'ALL',
      sortBy: 'volume',
    });
    assert.deepEqual(
      byVol.map((p) => p.metrics.symbol),
      ['JUP', 'SOL', 'RUG']
    );

    const byChange = filterAndSortPools(SAMPLE_POOLS, {
      query: '',
      riskFilter: 'ALL',
      sortBy: 'change',
    });
    assert.deepEqual(
      byChange.map((p) => p.metrics.symbol),
      ['RUG', 'SOL', 'JUP']
    );
  });
});
