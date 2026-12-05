import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateTokenRisk, type TokenPoolMetrics } from '../riskEngine.ts';

function makeMetrics(overrides: Partial<TokenPoolMetrics> = {}): TokenPoolMetrics {
  return {
    address: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN',
    name: 'Jupiter',
    symbol: 'JUP',
    priceUsd: 1.05,
    fdvUsd: 10_000_000,
    reserveUsd: 1_200_000,
    volume24hUsd: 850_000,
    priceChange24hPct: 4.2,
    buys24h: 420,
    sells24h: 390,
    dexName: 'Orca',
    poolCount: 3,
    ...overrides,
  };
}

describe('riskEngine', () => {
  it('scores a deep-liquidity healthy token as SAFE', () => {
    const report = evaluateTokenRisk(makeMetrics());
    assert.equal(report.verdict, 'SAFE');
    assert.ok(report.score >= 70, `Expected >= 70, got ${report.score}`);
  });

  it('scores zero-pool tokens as HIGH_RISK', () => {
    const report = evaluateTokenRisk(
      makeMetrics({
        poolCount: 0,
        reserveUsd: 0,
        volume24hUsd: 0,
        buys24h: 0,
        sells24h: 0,
      })
    );
    assert.equal(report.verdict, 'HIGH_RISK');
    assert.ok(report.score < 45, `Expected < 45, got ${report.score}`);
    assert.ok(report.flags.some((f) => f.label === 'No Active DEX Liquidity'));
  });

  it('flags thin liquidity + extreme FDV/liquidity rug trap as HIGH_RISK', () => {
    const report = evaluateTokenRisk(
      makeMetrics({
        reserveUsd: 4_500,
        fdvUsd: 15_000_000,
        volume24hUsd: 140_000,
        priceChange24hPct: 120,
        buys24h: 48,
        sells24h: 2,
      })
    );
    assert.equal(report.verdict, 'HIGH_RISK');
    assert.ok(report.flags.some((f) => f.label === 'Critically Low Liquidity'));
    assert.ok(report.flags.some((f) => f.label === 'Extreme FDV / Liquidity Trap'));
  });

  it('flags heavy sell-side pressure on moderate liquidity as CAUTION or HIGH_RISK', () => {
    const report = evaluateTokenRisk(
      makeMetrics({
        reserveUsd: 30_000,
        fdvUsd: 1_200_000,
        buys24h: 5,
        sells24h: 45,
      })
    );
    assert.notEqual(report.verdict, 'SAFE');
    assert.ok(report.flags.some((f) => f.label === 'Heavy Sell Pressure'));
  });
});
