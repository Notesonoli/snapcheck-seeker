import type { RiskVerdict } from './lib/riskEngine';

export const COLORS = {
  bg: '#0B0E14',
  surface: '#141923',
  surfaceAlt: '#1B2230',
  border: '#252F42',
  text: '#F3F6FC',
  textMuted: '#8F9BB3',
  solanaGreen: '#14F195',
  solanaPurple: '#9945FF',
  caution: '#FFB020',
  danger: '#FF4D6A',
  info: '#38BDF8',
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

export function shortenAddress(address: string, chars = 5): string {
  if (address.length <= chars * 2 + 3) return address;
  return `${address.slice(0, chars)}...${address.slice(-chars)}`;
}
