import { Buffer } from 'buffer';
import {
  Connection,
  LAMPORTS_PER_SOL,
  PublicKey,
  Transaction,
  TransactionInstruction,
} from '@solana/web3.js';
import {
  transact,
  type Web3MobileWallet,
} from '@solana-mobile/mobile-wallet-adapter-protocol-web3js';
import { getProxyBaseUrl } from './coingeckoClient';

export type SolanaCluster = 'devnet' | 'mainnet-beta';

export interface ConnectedWalletSession {
  publicKey: PublicKey;
  address: string;
  label?: string;
  authToken: string;
}

export interface WalletHolding {
  mint: string;
  uiAmount: number;
  decimals: number;
  isNativeSol?: boolean;
}

const APP_IDENTITY = {
  name: 'SnapCheck',
  uri: 'https://snapcheck-proxy.nightshift-oli.workers.dev',
  icon: 'icon.png',
};

const MEMO_PROGRAM_ID = new PublicKey('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr');
const TOKEN_PROGRAM_ID = new PublicKey('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA');
const WRAPPED_SOL_MINT = 'So11111111111111111111111111111111111111112';

function getRpcEndpoints(cluster: SolanaCluster): string[] {
  const proxyBase = getProxyBaseUrl();
  if (cluster === 'mainnet-beta') {
    return [
      `${proxyBase}/api/solana/rpc/mainnet-beta`,
      'https://solana-rpc.publicnode.com',
      'https://api.mainnet-beta.solana.com',
    ];
  }
  return [
    'https://solana-devnet.api.onfinality.io/public',
    'https://api.devnet.solana.com',
    `${proxyBase}/api/solana/rpc/devnet`,
  ];
}

async function withTimeout<T>(promise: Promise<T>, ms = 9_000): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`RPC timeout after ${ms}ms`)), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function withRpcFallback<T>(
  cluster: SolanaCluster,
  fn: (connection: Connection) => Promise<T>
): Promise<T> {
  const endpoints = getRpcEndpoints(cluster);
  let lastError: unknown;
  for (const endpoint of endpoints) {
    try {
      const connection = new Connection(endpoint, 'confirmed');
      return await withTimeout(fn(connection), 9_000);
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError instanceof Error
    ? lastError
    : new Error(`All ${cluster} RPC endpoints failed.`);
}

function toMwaChain(cluster: SolanaCluster): `solana:${string}` {
  return cluster === 'mainnet-beta' ? 'solana:mainnet' : 'solana:devnet';
}

function decodeMwaAddress(base64OrBase58: string): PublicKey {
  try {
    const bytes = Buffer.from(base64OrBase58, 'base64');
    if (bytes.length === 32) {
      return new PublicKey(bytes);
    }
  } catch {
    // Fallback to direct Base58 decode below
  }
  return new PublicKey(base64OrBase58);
}

async function authorizeWithRecovery(
  wallet: Web3MobileWallet,
  cluster: SolanaCluster,
  existingAuthToken?: string
) {
  const chain = toMwaChain(cluster);
  if (existingAuthToken) {
    try {
      return await wallet.authorize({
        chain,
        identity: APP_IDENTITY,
        auth_token: existingAuthToken,
      });
    } catch {
      // Stale or revoked session token — request a fresh authorization
    }
  }
  return wallet.authorize({
    chain,
    identity: APP_IDENTITY,
  });
}

function formatMwaError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (/Found no installed wallet/i.test(msg)) {
    return 'No Solana MWA wallet found. Install Phantom, Solflare, or Solana Fake Wallet.';
  }
  if (/cancellation|cancelled|declined|rejected/i.test(msg)) {
    return 'Wallet request was cancelled or declined.';
  }
  if (/websocket|session|timeout|closed/i.test(msg)) {
    return 'Wallet session dropped—tap Connect again (Solflare & Fake Wallet are also supported).';
  }
  return msg || 'MWA wallet communication failed. Tap to retry.';
}

export async function connectWallet(cluster: SolanaCluster): Promise<ConnectedWalletSession> {
  try {
    return await transact(async (wallet: Web3MobileWallet) => {
      const authResult = await authorizeWithRecovery(wallet, cluster);
      const primary = authResult.accounts[0];
      if (!primary) {
        throw new Error('Wallet returned no authorized accounts.');
      }

      const publicKey = decodeMwaAddress(primary.address);
      return {
        publicKey,
        address: publicKey.toBase58(),
        label: primary.label,
        authToken: authResult.auth_token,
      };
    });
  } catch (err) {
    throw new Error(formatMwaError(err));
  }
}

export async function disconnectWallet(authToken: string): Promise<void> {
  await transact(async (wallet: Web3MobileWallet) => {
    await wallet.deauthorize({ auth_token: authToken });
  });
}

export async function fetchWalletHoldings(
  publicKey: PublicKey,
  cluster: SolanaCluster
): Promise<WalletHolding[]> {
  const lamports = await withRpcFallback(cluster, (conn) => conn.getBalance(publicKey));

  const holdings: WalletHolding[] = [
    {
      mint: WRAPPED_SOL_MINT,
      uiAmount: lamports / LAMPORTS_PER_SOL,
      decimals: 9,
      isNativeSol: true,
    },
  ];

  try {
    const tokenAccounts = await withRpcFallback(cluster, (conn) =>
      conn.getParsedTokenAccountsByOwner(publicKey, { programId: TOKEN_PROGRAM_ID })
    );

    for (const item of tokenAccounts.value) {
      const info = item.account.data.parsed?.info;
      const uiAmount = Number(info?.tokenAmount?.uiAmount ?? 0);
      const decimals = Number(info?.tokenAmount?.decimals ?? 0);
      const mint = String(info?.mint ?? '');
      if (mint && uiAmount > 0) {
        holdings.push({ mint, uiAmount, decimals });
      }
    }
  } catch {
    // Keep native SOL holding visible even if an RPC throttles getParsedTokenAccountsByOwner
  }

  return holdings;
}

export async function signAndSendAuditMemo(
  tokenAddress: string,
  score: number,
  verdict: string,
  cluster: SolanaCluster,
  existingAuthToken?: string
): Promise<{ signature: string; explorerUrl: string }> {
  const { blockhash } = await withRpcFallback(cluster, (conn) =>
    conn.getLatestBlockhash('confirmed')
  );

  let walletOutcome: { rawTx?: Uint8Array; signature?: string };
  try {
    walletOutcome = await transact(async (wallet: Web3MobileWallet) => {
      const authResult = await authorizeWithRecovery(wallet, cluster, existingAuthToken);
      const primary = authResult.accounts[0];
      if (!primary) {
        throw new Error('No wallet account authorized for signing.');
      }

      const feePayer = decodeMwaAddress(primary.address);
      const memoText = `SnapCheck|mint=${tokenAddress}|score=${score}|verdict=${verdict}|ts=${new Date().toISOString()}`;

      const tx = new Transaction({
        feePayer,
        recentBlockhash: blockhash,
      }).add(
        new TransactionInstruction({
          keys: [{ pubkey: feePayer, isSigner: true, isWritable: true }],
          programId: MEMO_PROGRAM_ID,
          data: Buffer.from(memoText, 'utf8'),
        })
      );

      // Prefer signTransactions + our multi-RPC broadcast so Phantom's internal RPC never breaks signing
      try {
        const signedTxs = await wallet.signTransactions({ transactions: [tx] });
        if (signedTxs[0]) {
          return { rawTx: new Uint8Array(signedTxs[0].serialize()) };
        }
      } catch (signErr) {
        const msg = signErr instanceof Error ? signErr.message : String(signErr);
        if (/cancellation|cancelled|declined|rejected/i.test(msg)) {
          throw signErr;
        }
      }

      const signatures = await wallet.signAndSendTransactions({ transactions: [tx] });
      if (!signatures[0]) {
        throw new Error('Wallet did not return a transaction signature.');
      }
      return { signature: signatures[0] };
    });
  } catch (err) {
    throw new Error(formatMwaError(err));
  }

  const signature = walletOutcome.rawTx
    ? await withRpcFallback(cluster, (conn) =>
        conn.sendRawTransaction(walletOutcome.rawTx!, {
          skipPreflight: false,
          preflightCommitment: 'confirmed',
        })
      )
    : walletOutcome.signature!;

  const suffix = cluster === 'devnet' ? '?cluster=devnet' : '';
  return {
    signature,
    explorerUrl: `https://explorer.solana.com/tx/${signature}${suffix}`,
  };
}
