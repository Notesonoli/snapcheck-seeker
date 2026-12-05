const BASE58_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const BASE58_EXTRACT_RE = /\b([1-9A-HJ-NP-Za-km-z]{32,44})\b/;

export type ParsedSolanaInput =
  | {
      kind: 'solana_pay';
      raw: string;
      recipient: string;
      mintAddress?: string;
      lookupAddress: string;
      amount?: string;
      label?: string;
    }
  | {
      kind: 'address';
      raw: string;
      lookupAddress: string;
      sourceHint?: 'raw' | 'url';
    }
  | {
      kind: 'invalid';
      raw: string;
      reason: string;
    };

export function isValidSolanaBase58(value: string): boolean {
  return BASE58_RE.test(value.trim());
}

export function parseSolanaInput(rawInput: string): ParsedSolanaInput {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { kind: 'invalid', raw: rawInput, reason: 'Input is empty.' };
  }

  // 1. Solana Pay URI: solana:<recipient>?amount=...&spl-token=<mint>&label=...
  if (trimmed.toLowerCase().startsWith('solana:')) {
    const withoutScheme = trimmed.slice('solana:'.length);
    const [recipientPart, queryPart = ''] = withoutScheme.split('?');
    const recipient = recipientPart.trim();

    if (!isValidSolanaBase58(recipient)) {
      return {
        kind: 'invalid',
        raw: rawInput,
        reason: 'Solana Pay URI has an invalid recipient address.',
      };
    }

    const params = new URLSearchParams(queryPart);
    const splToken = params.get('spl-token')?.trim() || undefined;
    if (splToken && !isValidSolanaBase58(splToken)) {
      return {
        kind: 'invalid',
        raw: rawInput,
        reason: 'Solana Pay URI has an invalid spl-token mint address.',
      };
    }

    const amount = params.get('amount')?.trim() || undefined;
    const label = params.get('label')?.trim() || undefined;

    return {
      kind: 'solana_pay',
      raw: rawInput,
      recipient,
      mintAddress: splToken,
      // Default to Wrapped SOL mint if paying native SOL without spl-token
      lookupAddress: splToken ?? 'So11111111111111111111111111111111111111112',
      amount,
      label,
    };
  }

  // 2. Direct Base58 mint or wallet address
  if (isValidSolanaBase58(trimmed)) {
    return {
      kind: 'address',
      raw: rawInput,
      lookupAddress: trimmed,
      sourceHint: 'raw',
    };
  }

  // 3. URL containing a Solana address (e.g. Solscan, Birdeye, DexScreener, Jupiter)
  if (/^https?:\/\//i.test(trimmed)) {
    const match = trimmed.match(BASE58_EXTRACT_RE);
    if (match && isValidSolanaBase58(match[1])) {
      return {
        kind: 'address',
        raw: rawInput,
        lookupAddress: match[1],
        sourceHint: 'url',
      };
    }
  }

  return {
    kind: 'invalid',
    raw: rawInput,
    reason: 'Not a recognized Solana address, Solana Pay URI, or explorer URL.',
  };
}
