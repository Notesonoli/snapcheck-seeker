import React, { useCallback, useEffect, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { CoinGeckoAttribution } from '../components/CoinGeckoAttribution';
import { SkeletonLoader } from '../components/SkeletonLoader';
import { fetchPoolRadar, type AnalyzedToken, type PoolRadarItem } from '../lib/coingeckoClient';
import {
  COLORS,
  formatPct,
  formatUsd,
  verdictBg,
  verdictColor,
  verdictLabel,
} from '../theme';

interface Props {
  onSelectToken: (token: AnalyzedToken) => void;
}

export function RadarScreen({ onSelectToken }: Props) {
  const [feed, setFeed] = useState<'trending' | 'new-pools'>('trending');
  const [items, setItems] = useState<PoolRadarItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadFeed = useCallback(async (selected: 'trending' | 'new-pools', isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const data = await fetchPoolRadar(selected);
      setItems(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Solana pool feed.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadFeed(feed);
  }, [feed, loadFeed]);

  async function handleOpenPool(item: PoolRadarItem) {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onSelectToken({ metrics: item.metrics, risk: item.risk });
  }

  return (
    <ScrollView
      contentContainerStyle={styles.scroll}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => loadFeed(feed, true)}
          tintColor={COLORS.solanaGreen}
        />
      }
    >
      <View style={styles.headerRow}>
        <View style={styles.headerLeft}>
          <Text style={styles.eyebrow}>LIVE SOLANA POOLS</Text>
          <Text style={styles.title}>Onchain Pool Radar</Text>
        </View>
        {!loading && items.length > 0 && (
          <View style={styles.countPill}>
            <Text style={styles.countText}>{items.length} pools</Text>
          </View>
        )}
      </View>
      <Text style={styles.subtitle}>
        CoinGecko Solana pools scored live for liquidity depth, FDV ratios & swap balance.
      </Text>

      <View style={styles.segmented}>
        <Pressable
          style={[styles.segBtn, feed === 'trending' && styles.segActive]}
          onPress={() => setFeed('trending')}
        >
          <Text style={[styles.segText, feed === 'trending' && styles.segTextActive]}>
            🔥 Trending Pools
          </Text>
        </Pressable>
        <Pressable
          style={[styles.segBtn, feed === 'new-pools' && styles.segActive]}
          onPress={() => setFeed('new-pools')}
        >
          <Text style={[styles.segText, feed === 'new-pools' && styles.segTextActive]}>
            ✦ New Pools
          </Text>
        </Pressable>
      </View>

      {loading ? (
        <SkeletonLoader count={4} />
      ) : error ? (
        <View style={styles.errorCard}>
          <Text style={styles.errorText}>{error}</Text>
          <Pressable
            style={({ pressed }) => [styles.retryBtn, pressed && styles.pressed]}
            onPress={() => loadFeed(feed)}
          >
            <Text style={styles.retryText}>Retry Feed</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.list}>
          {items.map((item) => {
            const color = verdictColor(item.risk.verdict);
            const bg = verdictBg(item.risk.verdict);
            const pctPositive = item.metrics.priceChange24hPct >= 0;
            const totalTx = item.metrics.buys24h + item.metrics.sells24h;
            const buyFlex = totalTx > 0 ? Math.max(item.metrics.buys24h, 1) : 1;
            const sellFlex = totalTx > 0 ? Math.max(item.metrics.sells24h, 1) : 1;

            return (
              <Pressable
                key={item.poolAddress}
                style={({ pressed }) => [styles.poolCard, pressed && styles.pressed]}
                onPress={() => handleOpenPool(item)}
              >
                <View style={styles.poolHeader}>
                  <View style={styles.avatar}>
                    <Text style={styles.avatarText}>{item.metrics.symbol.slice(0, 3)}</Text>
                  </View>
                  <View style={styles.poolMeta}>
                    <Text style={styles.poolName} numberOfLines={1}>
                      {item.poolName}
                    </Text>
                    <View style={styles.dexRow}>
                      <View style={styles.dexBadge}>
                        <Text style={styles.dexText}>{item.metrics.dexName}</Text>
                      </View>
                      <Text
                        style={[
                          styles.pctText,
                          { color: pctPositive ? COLORS.solanaGreen : COLORS.danger },
                        ]}
                      >
                        {formatPct(item.metrics.priceChange24hPct)}
                      </Text>
                    </View>
                  </View>
                  <View style={[styles.pill, { borderColor: color, backgroundColor: bg }]}>
                    <Text style={[styles.pillText, { color }]}>
                      {item.risk.score} · {verdictLabel(item.risk.verdict)}
                    </Text>
                  </View>
                </View>

                <View style={styles.miniFlow}>
                  <View style={[styles.miniBuy, { flex: buyFlex }]} />
                  <View style={[styles.miniSell, { flex: sellFlex }]} />
                </View>

                <View style={styles.poolStats}>
                  <Text style={styles.statText}>Price {formatUsd(item.metrics.priceUsd)}</Text>
                  <Text style={styles.statText}>Liq {formatUsd(item.metrics.reserveUsd)}</Text>
                  <Text style={styles.statText}>Vol {formatUsd(item.metrics.volume24hUsd)}</Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      )}

      <CoinGeckoAttribution />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: 16, paddingBottom: 30 },
  pressed: { opacity: 0.78 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  headerLeft: { flex: 1 },
  eyebrow: {
    color: COLORS.solanaGreen,
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: 1.1,
    marginBottom: 4,
  },
  title: { color: COLORS.text, fontSize: 24, fontWeight: '900', letterSpacing: -0.3 },
  countPill: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  countText: { color: COLORS.textSecondary, fontSize: 11, fontWeight: '700' },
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
  segBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  segActive: {
    backgroundColor: COLORS.surfaceAlt,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
  },
  segText: { color: COLORS.textMuted, fontWeight: '800', fontSize: 13 },
  segTextActive: { color: COLORS.solanaGreen },
  errorCard: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.danger,
    borderRadius: 16,
    padding: 16,
    gap: 10,
  },
  errorText: { color: COLORS.danger, fontSize: 13, fontWeight: '600' },
  retryBtn: {
    alignSelf: 'flex-start',
    backgroundColor: COLORS.surfaceAlt,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
  },
  retryText: { color: COLORS.text, fontWeight: '800', fontSize: 12 },
  list: { gap: 10 },
  poolCard: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 16,
    padding: 14,
    gap: 10,
  },
  poolHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: COLORS.surfaceAlt,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: { color: COLORS.text, fontSize: 11, fontWeight: '900' },
  poolMeta: { flex: 1, gap: 4 },
  poolName: { color: COLORS.text, fontSize: 15, fontWeight: '800' },
  dexRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dexBadge: {
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  dexText: { color: COLORS.textMuted, fontSize: 10.5, fontWeight: '700' },
  pctText: { fontSize: 11.5, fontWeight: '800', fontVariant: ['tabular-nums'] },
  pill: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  pillText: { fontSize: 10.5, fontWeight: '900', fontVariant: ['tabular-nums'] },
  miniFlow: {
    flexDirection: 'row',
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
    gap: 2,
  },
  miniBuy: { backgroundColor: COLORS.solanaGreen },
  miniSell: { backgroundColor: COLORS.danger },
  poolStats: { flexDirection: 'row', justifyContent: 'space-between' },
  statText: {
    color: COLORS.textSecondary,
    fontSize: 11.5,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
});
