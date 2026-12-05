export type RiskVerdict = 'SAFE' | 'CAUTION' | 'HIGH_RISK';
export type RiskSeverity = 'info' | 'warn' | 'danger';

export interface RiskFlag {
  severity: RiskSeverity;
  label: string;
  detail: string;
}

export interface TokenPoolMetrics {
  address: string;
  name: string;
  symbol: string;
  priceUsd: number;
  fdvUsd: number;
  reserveUsd: number;
  volume24hUsd: number;
  priceChange24hPct: number;
  buys24h: number;
  sells24h: number;
  dexName: string;
  poolCount: number;
}

export interface RiskReport {
  score: number;
  verdict: RiskVerdict;
  flags: RiskFlag[];
  fdvToLiquidityRatio: number | null;
  volumeToLiquidityRatio: number | null;
}

export function evaluateTokenRisk(metrics: TokenPoolMetrics): RiskReport {
  let score = 85;
  const flags: RiskFlag[] = [];

  const reserve = Math.max(0, metrics.reserveUsd);
  const fdv = Math.max(0, metrics.fdvUsd);
  const volume = Math.max(0, metrics.volume24hUsd);
  const buys = Math.max(0, metrics.buys24h);
  const sells = Math.max(0, metrics.sells24h);
  const totalTx = buys + sells;

  const fdvToLiquidityRatio = reserve > 0 && fdv > 0 ? fdv / reserve : null;
  const volumeToLiquidityRatio = reserve > 0 ? volume / reserve : null;

  // 1. Liquidity Depth
  if (metrics.poolCount === 0 || reserve === 0) {
    score -= 45;
    flags.push({
      severity: 'danger',
      label: 'No Active DEX Liquidity',
      detail: 'CoinGecko found no funded liquidity pools for this address.',
    });
  } else if (reserve < 10_000) {
    score -= 35;
    flags.push({
      severity: 'danger',
      label: 'Critically Low Liquidity',
      detail: `Pool reserve is $${Math.round(reserve).toLocaleString()} — high slippage / rug risk.`,
    });
  } else if (reserve < 50_000) {
    score -= 20;
    flags.push({
      severity: 'warn',
      label: 'Thin Liquidity',
      detail: `Pool reserve is $${Math.round(reserve).toLocaleString()} (under $50k).`,
    });
  } else if (reserve >= 250_000) {
    score += 5;
    flags.push({
      severity: 'info',
      label: 'Deep Pool Liquidity',
      detail: `Backed by $${Math.round(reserve).toLocaleString()} in pool reserves.`,
    });
  }

  // 2. FDV / Liquidity Ratio
  if (fdvToLiquidityRatio !== null) {
    if (fdvToLiquidityRatio > 100) {
      score -= 25;
      flags.push({
        severity: 'danger',
        label: 'Extreme FDV / Liquidity Trap',
        detail: `FDV is ${fdvToLiquidityRatio.toFixed(0)}x higher than pool liquidity.`,
      });
    } else if (fdvToLiquidityRatio > 30) {
      score -= 12;
      flags.push({
        severity: 'warn',
        label: 'Elevated FDV / Liquidity Ratio',
        detail: `FDV is ${fdvToLiquidityRatio.toFixed(1)}x pool liquidity.`,
      });
    }
  }

  // 3. Volume Turnover
  if (volumeToLiquidityRatio !== null) {
    if (volumeToLiquidityRatio > 20) {
      score -= 10;
      flags.push({
        severity: 'warn',
        label: 'Hyper-Turnover Pool',
        detail: `24h volume is ${volumeToLiquidityRatio.toFixed(1)}x liquidity — watch for wash trading.`,
      });
    } else if (reserve >= 10_000 && volumeToLiquidityRatio < 0.02) {
      score -= 8;
      flags.push({
        severity: 'warn',
        label: 'Low 24h Activity',
        detail: 'Minimal trading volume relative to pool reserves.',
      });
    }
  }

  // 4. Buy / Sell Order Flow Balance
  if (totalTx < 10 && metrics.poolCount > 0) {
    score -= 10;
    flags.push({
      severity: 'warn',
      label: 'Sparse 24h Transactions',
      detail: `Only ${totalTx} swaps recorded in the past 24h.`,
    });
  } else if (totalTx >= 20) {
    const sellShare = sells / totalTx;
    const buyShare = buys / totalTx;
    if (sellShare > 0.8) {
      score -= 15;
      flags.push({
        severity: 'danger',
        label: 'Heavy Sell Pressure',
        detail: `${Math.round(sellShare * 100)}% of 24h transactions are sells.`,
      });
    } else if (buyShare > 0.92 && reserve < 50_000) {
      score -= 15;
      flags.push({
        severity: 'warn',
        label: 'One-Sided Buy Flow',
        detail: `${Math.round(buyShare * 100)}% buys on thin liquidity — verify sells are enabled.`,
      });
    }
  }

  // 5. 24h Volatility
  const absMove = Math.abs(metrics.priceChange24hPct);
  if (absMove > 75) {
    score -= 12;
    flags.push({
      severity: 'warn',
      label: 'Extreme 24h Volatility',
      detail: `${metrics.priceChange24hPct >= 0 ? '+' : ''}${metrics.priceChange24hPct.toFixed(1)}% price move in 24h.`,
    });
  }

  if (flags.length === 0) {
    flags.push({
      severity: 'info',
      label: 'Healthy Pool Profile',
      detail: 'Liquidity, FDV ratio, and 24h swap balance are within normal ranges.',
    });
  }

  const clampedScore = Math.max(0, Math.min(100, Math.round(score)));
  const verdict: RiskVerdict =
    clampedScore >= 70 ? 'SAFE' : clampedScore >= 45 ? 'CAUTION' : 'HIGH_RISK';

  return {
    score: clampedScore,
    verdict,
    flags,
    fdvToLiquidityRatio,
    volumeToLiquidityRatio,
  };
}
