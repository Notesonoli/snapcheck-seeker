import type { RiskVerdict } from './lib/riskEngine';

export const COLORS = {
  bg: '#06080D',
  surface: '#0F141E',
  surfaceElevated: '#151C2A',
  surfaceAlt: '#171F2E',
  border: 'rgba(255, 255, 255, 0.08)',
  borderStrong: 'rgba(255, 255, 255, 0.14)',
  text: '#F5F7FC',
  textSecondary: '#C2CBE0',
  textMuted: '#7E8BA3',
  solanaGreen: '#14F195',
  solanaGreenBg: 'rgba(20, 241, 149, 0.12)',
  solanaPurple: '#9945FF',
  solanaPurpleBg: 'rgba(153, 69, 255, 0.15)',
  caution: '#FFB020',
  cautionBg: 'rgba(255, 176, 32, 0.13)',
  danger: '#FF4D6A',
  dangerBg: 'rgba(255, 77, 106, 0.13)',
  info: '#38BDF8',
  infoBg: 'rgba(56, 189, 248, 0.12)',
};

export function verdictColor(verdict: RiskVerdict): string {
  switch (verdict) {
    case 'SAFE':
      return COLORS.solanaGreen;
    case 'CAUTION':
      return COLORS.caution;
    case 'HIGH_RISK':
      return COLORS.danger;
  }
}

export function verdictBg(verdict: RiskVerdict): string {
  switch (verdict) {
    case 'SAFE':
      return COLORS.solanaGreenBg;
    case 'CAUTION':
      return COLORS.cautionBg;
    case 'HIGH_RISK':
      return COLORS.dangerBg;
  }
}

export function verdictLabel(verdict: RiskVerdict): string {
  switch (verdict) {
    case 'SAFE':
      return 'LOW RISK';
    case 'CAUTION':
      return 'CAUTION';
    case 'HIGH_RISK':
      return 'HIGH RISK';
  }
}

export function formatUsd(value: number): string {
  if (!Number.isFinite(value) || value === 0) return '$0.00';
  if (value < 0.0001) return `$${value.toExponential(2)}`;
  if (value < 1) return `$${value.toFixed(6).replace(/0+$/, '').replace(/\.$/, '')}`;
  if (value >= 1_000_000_000) return `$${(value / 1_000_000_000).toFixed(2)}B`;
  if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(2)}M`;
  if (value >= 1_000) return `$${(value / 1_000).toFixed(1)}K`;
  return `$${value.toFixed(2)}`;
}

export function formatPct(pct: number): string {
  if (!Number.isFinite(pct)) return '0.0%';
  const sign = pct > 0 ? '+' : '';
  return `${sign}${pct.toFixed(1)}%`;
}

export function formatRatio(ratio: number | null): string {
  if (ratio === null || !Number.isFinite(ratio)) return '—';
  if (ratio >= 100) return `${ratio.toFixed(0)}x`;
  return `${ratio.toFixed(1)}x`;
}

export function shortenAddress(address: string, chars = 5): string {
  if (address.length <= chars * 2 + 3) return address;
  return `${address.slice(0, chars)}...${address.slice(-chars)}`;
}
