import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { isValidSolanaBase58, parseSolanaInput } from '../solanaParser.ts';

describe('solanaParser', () => {
  it('validates Base58 addresses', () => {
    assert.equal(isValidSolanaBase58('So11111111111111111111111111111111111111112'), true);
    assert.equal(isValidSolanaBase58('JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN'), true);
    assert.equal(isValidSolanaBase58('not-base58'), false);
  });

  it('parses a raw Solana mint address', () => {
    const mint = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263';
    const parsed = parseSolanaInput(mint);
    assert.equal(parsed.kind, 'address');
    if (parsed.kind === 'address') {
      assert.equal(parsed.lookupAddress, mint);
      assert.equal(parsed.sourceHint, 'raw');
    }
  });

  it('parses a Solana Pay URI with spl-token mint', () => {
    const recipient = '9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin';
    const usdc = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
    const parsed = parseSolanaInput(
      `solana:${recipient}?amount=12.5&spl-token=${usdc}&label=Coffee%20Shop`
    );
    assert.equal(parsed.kind, 'solana_pay');
    if (parsed.kind === 'solana_pay') {
      assert.equal(parsed.recipient, recipient);
      assert.equal(parsed.mintAddress, usdc);
      assert.equal(parsed.lookupAddress, usdc);
      assert.equal(parsed.amount, '12.5');
      assert.equal(parsed.label, 'Coffee Shop');
    }
  });

  it('parses a Solscan / explorer token URL', () => {
    const mint = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN';
    const parsed = parseSolanaInput(`https://solscan.io/token/${mint}`);
    assert.equal(parsed.kind, 'address');
    if (parsed.kind === 'address') {
      assert.equal(parsed.lookupAddress, mint);
      assert.equal(parsed.sourceHint, 'url');
    }
  });

  it('rejects empty and malformed inputs cleanly', () => {
    assert.equal(parseSolanaInput('   ').kind, 'invalid');
    assert.equal(parseSolanaInput('https://example.com/hello').kind, 'invalid');
    assert.equal(parseSolanaInput('solana:bad-address').kind, 'invalid');
  });
});
