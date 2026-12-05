import React, { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { CoinGeckoAttribution } from '../components/CoinGeckoAttribution';
import { fetchMultiTokens, type AnalyzedToken } from '../lib/coingeckoClient';
import {
  connectWallet,
  disconnectWallet,
  fetchWalletHoldings,
  type ConnectedWalletSession,
  type SolanaCluster,
  type WalletHolding,
} from '../lib/mwaClient';
import { COLORS, formatUsd, shortenAddress, verdictColor, verdictLabel } from '../theme';

interface Props {
  cluster: SolanaCluster;
  onChangeCluster: (cluster: SolanaCluster) => void;
  session: ConnectedWalletSession | null;
  onChangeSession: (session: ConnectedWalletSession | null) => void;
  onSelectToken: (token: AnalyzedToken) => void;
}

interface AuditedHolding {
  holding: WalletHolding;
  analyzed?: AnalyzedToken;
  usdValue: number;
}

export function WalletAuditScreen({
  cluster,
  onChangeCluster,
  session,
  onChangeSession,
  onSelectToken,
}: Props) {
  const [loading, setLoading] = useState(false);
  const [audited, setAudited] = useState<AuditedHolding[]>([]);
  const [error, setError] = useState<string | null>(null);

  async function runAudit(activeSession: ConnectedWalletSession, activeCluster: SolanaCluster) {
    setLoading(true);
    setError(null);
    try {
      const holdings = await fetchWalletHoldings(activeSession.publicKey, activeCluster);
      const mints = holdings.map((h) => h.mint);
      let analyzedMap: Record<string, AnalyzedToken> = {};
      if (mints.length > 0) {
        try {
          analyzedMap = await fetchMultiTokens(mints);
        } catch {
          // Allow RPC holdings display even if proxy is offline or unconfigured
        }
      }

      const rows: AuditedHolding[] = holdings.map((holding) => {
        const analyzed = analyzedMap[holding.mint];
        const price = analyzed?.metrics.priceUsd ?? 0;
        return {
          holding,
          analyzed,
          usdValue: holding.uiAmount * price,
        };
      });
      setAudited(rows);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to audit wallet holdings.');
    } finally {
      setLoading(false);
    }
  }

  async function handleConnect() {
    setError(null);
    setLoading(true);
    try {
      const newSession = await connectWallet(cluster);
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onChangeSession(newSession);
      await runAudit(newSession, cluster);
    } catch (err) {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to connect via Mobile Wallet Adapter. Install Fake Wallet or Phantom.'
      );
      setLoading(false);
    }
  }

  async function handleDisconnect() {
    if (!session) return;
    try {
      await disconnectWallet(session.authToken);
    } catch {
      // Ignore wallet deauth errors if session already expired
    }
    onChangeSession(null);
    setAudited([]);
  }

  const totalUsd = audited.reduce((sum, item) => sum + item.usdValue, 0);

  return (
    <ScrollView contentContainerStyle={styles.scroll}>
      <Text style={styles.title}>MWA Wallet Audit</Text>
      <Text style={styles.subtitle}>
        Connect via Solana Mobile Wallet Adapter to score every SPL token you hold.
      </Text>

      <View style={styles.clusterRow}>
        {(['devnet', 'mainnet-beta'] as SolanaCluster[]).map((c) => (
          <Pressable
            key={c}
            style={[styles.clusterBtn, cluster === c && styles.clusterActive]}
            onPress={() => {
              onChangeCluster(c);
              if (session) runAudit(session, c);
            }}
          >
            <Text style={[styles.clusterText, cluster === c && styles.clusterTextActive]}>
              {c === 'devnet' ? 'Solana Devnet' : 'Solana Mainnet'}
            </Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.card}>
        {session ? (
          <>
            <View style={styles.connectedRow}>
              <View>
                <Text style={styles.connectedLabel}>Connected Wallet ({session.label || 'MWA'})</Text>
                <Text style={styles.walletAddr}>{shortenAddress(session.address, 8)}</Text>
              </View>
              <Pressable style={styles.disconnectBtn} onPress={handleDisconnect}>
                <Text style={styles.disconnectText}>Disconnect</Text>
              </Pressable>
            </View>
            <View style={styles.totalBox}>
              <Text style={styles.totalLabel}>Estimated Portfolio Value</Text>
              <Text style={styles.totalValue}>{formatUsd(totalUsd)}</Text>
            </View>
            <Pressable
              style={styles.refreshBtn}
              onPress={() => runAudit(session, cluster)}
              disabled={loading}
            >
              <Text style={styles.refreshText}>Refresh Holdings & Risk Scores</Text>
            </Pressable>
          </>
        ) : (
          <Pressable style={styles.connectBtn} onPress={handleConnect} disabled={loading}>
            {loading ? (
              <ActivityIndicator color="#0B0E14" />
            ) : (
              <Text style={styles.connectBtnText}>Connect Wallet via MWA</Text>
            )}
          </Pressable>
        )}

        {error && <Text style={styles.errorText}>{error}</Text>}
      </View>

      {loading && session && (
        <View style={styles.centerBox}>
          <ActivityIndicator color={COLORS.solanaGreen} />
        </View>
      )}

      <View style={styles.list}>
        {audited.map((row) => {
          const symbol = row.holding.isNativeSol
            ? 'SOL'
            : row.analyzed?.metrics.symbol || shortenAddress(row.holding.mint, 4);
          const verdict = row.analyzed?.risk.verdict;
          const color = verdict ? verdictColor(verdict) : COLORS.textMuted;

          return (
            <Pressable
              key={row.holding.mint}
              style={styles.holdingCard}
              onPress={() => row.analyzed && onSelectToken(row.analyzed)}
              disabled={!row.analyzed}
            >
              <View style={styles.holdingLeft}>
                <Text style={styles.holdingSymbol}>{symbol}</Text>
                <Text style={styles.holdingAmt}>
                  {row.holding.uiAmount.toLocaleString(undefined, { maximumFractionDigits: 4 })} ·{' '}
                  {formatUsd(row.usdValue)}
                </Text>
              </View>
              {row.analyzed && verdict ? (
                <View style={[styles.pill, { borderColor: color }]}>
                  <Text style={[styles.pillText, { color }]}>
                    {row.analyzed.risk.score} · {verdictLabel(verdict)}
                  </Text>
                </View>
              ) : (
                <Text style={styles.unrated}>Unindexed</Text>
              )}
            </Pressable>
          );
        })}
      </View>

      <CoinGeckoAttribution />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: 16, paddingBottom: 28 },
  title: { color: COLORS.text, fontSize: 22, fontWeight: '800' },
  subtitle: { color: COLORS.textMuted, fontSize: 13, marginTop: 4, marginBottom: 14 },
  clusterRow: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  clusterBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  clusterActive: { borderColor: COLORS.solanaPurple, backgroundColor: COLORS.surfaceAlt },
  clusterText: { color: COLORS.textMuted, fontWeight: '700', fontSize: 12 },
  clusterTextActive: { color: COLORS.text },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    marginBottom: 14,
    gap: 10,
  },
  connectedRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  connectedLabel: { color: COLORS.solanaGreen, fontSize: 11, fontWeight: '800' },
  walletAddr: { color: COLORS.text, fontSize: 14, fontWeight: '700', marginTop: 2 },
  disconnectBtn: {
    backgroundColor: COLORS.surfaceAlt,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  disconnectText: { color: COLORS.textMuted, fontSize: 12, fontWeight: '700' },
  totalBox: {
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 12,
    padding: 12,
  },
  totalLabel: { color: COLORS.textMuted, fontSize: 11, fontWeight: '700' },
  totalValue: { color: COLORS.text, fontSize: 22, fontWeight: '900', marginTop: 2 },
  refreshBtn: {
    backgroundColor: COLORS.surfaceAlt,
    borderWidth: 1,
    borderColor: COLORS.solanaGreen,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
  },
  refreshText: { color: COLORS.solanaGreen, fontSize: 13, fontWeight: '700' },
  connectBtn: {
    backgroundColor: COLORS.solanaGreen,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  connectBtnText: { color: '#0B0E14', fontSize: 15, fontWeight: '800' },
  errorText: { color: COLORS.danger, fontSize: 12, fontWeight: '600' },
  centerBox: { paddingVertical: 18, alignItems: 'center' },
  list: { gap: 8 },
  holdingCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  holdingLeft: { flex: 1 },
  holdingSymbol: { color: COLORS.text, fontSize: 16, fontWeight: '800' },
  holdingAmt: { color: COLORS.textMuted, fontSize: 12, marginTop: 2 },
  pill: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    backgroundColor: COLORS.surfaceAlt,
  },
  pillText: { fontSize: 11, fontWeight: '800' },
  unrated: { color: COLORS.textMuted, fontSize: 11, fontWeight: '600' },
});
