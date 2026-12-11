import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { CoinGeckoAttribution } from '../components/CoinGeckoAttribution';
import { SkeletonLoader } from '../components/SkeletonLoader';
import { fetchMultiTokens, type AnalyzedToken } from '../lib/coingeckoClient';
import {
  connectWallet,
  disconnectWallet,
  fetchWalletHoldings,
  type ConnectedWalletSession,
  type SolanaCluster,
  type WalletHolding,
} from '../lib/mwaClient';
import {
  COLORS,
  formatUsd,
  shortenAddress,
  verdictBg,
  verdictColor,
  verdictLabel,
} from '../theme';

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

const HoldingRow = React.memo(function HoldingRow({
  row,
  onSelect,
}: {
  row: AuditedHolding;
  onSelect: (token: AnalyzedToken) => void;
}) {
  const symbol = row.holding.isNativeSol
    ? 'SOL'
    : row.analyzed?.metrics.symbol || shortenAddress(row.holding.mint, 4);
  const verdict = row.analyzed?.risk.verdict;
  const color = verdict ? verdictColor(verdict) : COLORS.textMuted;
  const bg = verdict ? verdictBg(verdict) : COLORS.surfaceAlt;

  return (
    <Pressable
      style={({ pressed }) => [
        styles.holdingCard,
        pressed && row.analyzed && styles.pressed,
      ]}
      onPress={() => row.analyzed && onSelect(row.analyzed)}
      disabled={!row.analyzed}
    >
      <View style={styles.holdingAvatar}>
        <Text style={styles.holdingAvatarText}>{symbol.slice(0, 3)}</Text>
      </View>
      <View style={styles.holdingLeft}>
        <Text style={styles.holdingSymbol}>{symbol}</Text>
        <Text style={styles.holdingAmt}>
          {row.holding.uiAmount.toLocaleString(undefined, { maximumFractionDigits: 4 })} ·{' '}
          {formatUsd(row.usdValue)}
        </Text>
      </View>
      {row.analyzed && verdict ? (
        <View style={[styles.pill, { borderColor: color, backgroundColor: bg }]}>
          <Text style={[styles.pillText, { color }]}>
            {row.analyzed.risk.score} · {verdictLabel(verdict)}
          </Text>
        </View>
      ) : (
        <Text style={styles.unrated}>Unindexed</Text>
      )}
    </Pressable>
  );
});

export function WalletAuditScreen({
  cluster,
  onChangeCluster,
  session,
  onChangeSession,
  onSelectToken,
}: Props) {
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [audited, setAudited] = useState<AuditedHolding[]>([]);
  const [error, setError] = useState<string | null>(null);

  const runAudit = useCallback(
    async (
      activeSession: ConnectedWalletSession,
      activeCluster: SolanaCluster,
      isRefresh = false
    ) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const holdings = await fetchWalletHoldings(activeSession.publicKey, activeCluster);
        const mints = holdings.map((h) => h.mint);
        let analyzedMap: Record<string, AnalyzedToken> = {};
        if (mints.length > 0) {
          try {
            analyzedMap = await fetchMultiTokens(mints);
          } catch {
            // Allow RPC holdings display even if proxy is unreachable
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
        setRefreshing(false);
      }
    },
    []
  );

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

  const totalUsd = useMemo(
    () => audited.reduce((sum, item) => sum + item.usdValue, 0),
    [audited]
  );
  const avgScore = useMemo(() => {
    const ratedRows = audited.filter((r) => Boolean(r.analyzed));
    if (ratedRows.length === 0) return null;
    return Math.round(
      ratedRows.reduce((sum, r) => sum + (r.analyzed?.risk.score ?? 0), 0) / ratedRows.length
    );
  }, [audited]);

  const renderItem = useCallback(
    ({ item }: { item: AuditedHolding }) => <HoldingRow row={item} onSelect={onSelectToken} />,
    [onSelectToken]
  );

  const keyExtractor = useCallback((item: AuditedHolding) => item.holding.mint, []);

  const headerElement = (
    <View>
      <Text style={styles.eyebrow}>MOBILE WALLET ADAPTER</Text>
      <Text style={styles.title}>Wallet Risk Audit</Text>
      <Text style={styles.subtitle}>
        Authorize with Phantom, Solflare, Fake Wallet, or Seeker Seed Vault to audit SPL holdings.
      </Text>

      <View style={styles.segmented}>
        {(['devnet', 'mainnet-beta'] as SolanaCluster[]).map((c) => (
          <Pressable
            key={c}
            style={[styles.segBtn, cluster === c && styles.segActive]}
            onPress={() => {
              onChangeCluster(c);
              if (session) runAudit(session, c);
            }}
          >
            <Text style={[styles.segText, cluster === c && styles.segTextActive]}>
              {c === 'devnet' ? 'Solana Devnet' : 'Solana Mainnet'}
            </Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.card}>
        {session ? (
          <>
            <View style={styles.connectedRow}>
              <View style={styles.walletInfo}>
                <View style={styles.liveDotRow}>
                  <View style={styles.liveDot} />
                  <Text style={styles.connectedLabel}>
                    {session.label || 'MWA Session Active'}
                  </Text>
                </View>
                <Text style={styles.walletAddr}>{shortenAddress(session.address, 8)}</Text>
              </View>
              <Pressable
                style={({ pressed }) => [styles.disconnectBtn, pressed && styles.pressed]}
                onPress={handleDisconnect}
              >
                <Text style={styles.disconnectText}>Disconnect</Text>
              </Pressable>
            </View>

            <View style={styles.heroStats}>
              <View style={styles.totalBox}>
                <Text style={styles.totalLabel}>PORTFOLIO VALUE</Text>
                <Text style={styles.totalValue}>{formatUsd(totalUsd)}</Text>
              </View>
              <View style={styles.healthBox}>
                <Text style={styles.totalLabel}>AVG HEALTH</Text>
                <Text
                  style={[
                    styles.healthValue,
                    {
                      color:
                        avgScore === null
                          ? COLORS.textMuted
                          : avgScore >= 70
                            ? COLORS.solanaGreen
                            : avgScore >= 45
                              ? COLORS.caution
                              : COLORS.danger,
                    },
                  ]}
                >
                  {avgScore !== null ? `${avgScore}/100` : '—'}
                </Text>
              </View>
            </View>

            <Pressable
              style={({ pressed }) => [styles.refreshBtn, pressed && styles.pressed]}
              onPress={() => runAudit(session, cluster)}
              disabled={loading}
            >
              <Text style={styles.refreshText}>↻ Refresh Holdings & Risk Scores</Text>
            </Pressable>
          </>
        ) : (
          <View style={styles.connectBox}>
            <Text style={styles.connectTitle}>No Wallet Connected</Text>
            <Text style={styles.connectDesc}>
              Connect your Solana mobile wallet to value holdings and flag risky tokens automatically.
            </Text>
            <Pressable
              style={({ pressed }) => [styles.connectBtn, pressed && styles.pressed]}
              onPress={handleConnect}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator color="#06080D" />
              ) : (
                <Text style={styles.connectBtnText}>Connect Wallet via MWA</Text>
              )}
            </Pressable>
          </View>
        )}

        {error && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}
      </View>

      {loading && session && <SkeletonLoader count={3} />}
    </View>
  );

  return (
    <FlatList
      data={loading && session ? [] : audited}
      keyExtractor={keyExtractor}
      renderItem={renderItem}
      ListHeaderComponent={headerElement}
      ListFooterComponent={<CoinGeckoAttribution />}
      contentContainerStyle={styles.scroll}
      initialNumToRender={8}
      maxToRenderPerBatch={6}
      windowSize={5}
      removeClippedSubviews
      overScrollMode="never"
      showsVerticalScrollIndicator={false}
      refreshControl={
        session ? (
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => runAudit(session, cluster, true)}
            tintColor={COLORS.solanaGreen}
          />
        ) : undefined
      }
    />
  );
}

const styles = StyleSheet.create({
  scroll: { padding: 16, paddingBottom: 30 },
  pressed: { opacity: 0.78 },
  eyebrow: {
    color: COLORS.solanaPurple,
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: 1.1,
    marginBottom: 4,
  },
  title: { color: COLORS.text, fontSize: 24, fontWeight: '900', letterSpacing: -0.3 },
  subtitle: { color: COLORS.textMuted, fontSize: 13, marginTop: 4, marginBottom: 14, lineHeight: 19 },
  segmented: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 4,
    gap: 4,
    marginBottom: 14,
  },
  segBtn: { flex: 1, paddingVertical: 10, borderRadius: 10, alignItems: 'center' },
  segActive: {
    backgroundColor: COLORS.surfaceAlt,
    borderWidth: 1,
    borderColor: COLORS.solanaPurple,
  },
  segText: { color: COLORS.textMuted, fontWeight: '800', fontSize: 12.5 },
  segTextActive: { color: COLORS.text },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 15,
    marginBottom: 14,
    gap: 12,
  },
  connectedRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  walletInfo: { flex: 1, gap: 2 },
  liveDotRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: COLORS.solanaGreen },
  connectedLabel: { color: COLORS.solanaGreen, fontSize: 11.5, fontWeight: '800' },
  walletAddr: { color: COLORS.text, fontSize: 14, fontWeight: '800', fontFamily: 'monospace' },
  disconnectBtn: {
    backgroundColor: COLORS.surfaceAlt,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  disconnectText: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '700' },
  heroStats: { flexDirection: 'row', gap: 8 },
  totalBox: {
    flex: 1.4,
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 13,
    padding: 13,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  healthBox: {
    flex: 1,
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 13,
    padding: 13,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  totalLabel: { color: COLORS.textMuted, fontSize: 10, fontWeight: '800', letterSpacing: 0.7 },
  totalValue: {
    color: COLORS.text,
    fontSize: 21,
    fontWeight: '900',
    marginTop: 4,
    fontVariant: ['tabular-nums'],
  },
  healthValue: {
    fontSize: 21,
    fontWeight: '900',
    marginTop: 4,
    fontVariant: ['tabular-nums'],
  },
  refreshBtn: {
    backgroundColor: COLORS.solanaGreenBg,
    borderWidth: 1,
    borderColor: COLORS.solanaGreen,
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: 'center',
  },
  refreshText: { color: COLORS.solanaGreen, fontSize: 13, fontWeight: '800' },
  connectBox: { gap: 10 },
  connectTitle: { color: COLORS.text, fontSize: 16, fontWeight: '800' },
  connectDesc: { color: COLORS.textMuted, fontSize: 13, lineHeight: 19 },
  connectBtn: {
    backgroundColor: COLORS.solanaGreen,
    borderRadius: 13,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 2,
  },
  connectBtnText: { color: '#06080D', fontSize: 14.5, fontWeight: '900' },
  errorBox: {
    backgroundColor: COLORS.dangerBg,
    borderWidth: 1,
    borderColor: COLORS.danger,
    borderRadius: 10,
    padding: 10,
  },
  errorText: { color: COLORS.danger, fontSize: 12, fontWeight: '700' },
  holdingCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 13,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    marginBottom: 8,
  },
  holdingAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: COLORS.surfaceAlt,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    justifyContent: 'center',
    alignItems: 'center',
  },
  holdingAvatarText: { color: COLORS.text, fontSize: 11, fontWeight: '900' },
  holdingLeft: { flex: 1 },
  holdingSymbol: { color: COLORS.text, fontSize: 15.5, fontWeight: '800' },
  holdingAmt: {
    color: COLORS.textMuted,
    fontSize: 12,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  pill: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  pillText: { fontSize: 10.5, fontWeight: '900', fontVariant: ['tabular-nums'] },
  unrated: { color: COLORS.textMuted, fontSize: 11, fontWeight: '600' },
});
