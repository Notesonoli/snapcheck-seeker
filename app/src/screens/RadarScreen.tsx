import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { CoinGeckoAttribution } from '../components/CoinGeckoAttribution';
import { fetchPoolRadar, type AnalyzedToken, type PoolRadarItem } from '../lib/coingeckoClient';
import { COLORS, formatUsd, verdictColor, verdictLabel } from '../theme';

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
      <Text style={styles.title}>Live Solana Pool Radar</Text>
      <Text style={styles.subtitle}>
        Real-time CoinGecko Onchain pools scored for liquidity depth & rug signals.
      </Text>

      <View style={styles.toggleRow}>
        <Pressable
          style={[styles.toggleBtn, feed === 'trending' && styles.toggleActive]}
          onPress={() => setFeed('trending')}
        >
          <Text style={[styles.toggleText, feed === 'trending' && styles.toggleTextActive]}>
            Trending Pools
          </Text>
        </Pressable>
        <Pressable
          style={[styles.toggleBtn, feed === 'new-pools' && styles.toggleActive]}
          onPress={() => setFeed('new-pools')}
        >
          <Text style={[styles.toggleText, feed === 'new-pools' && styles.toggleTextActive]}>
            New Pools
          </Text>
        </Pressable>
      </View>

      {loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator color={COLORS.solanaGreen} size="large" />
        </View>
      ) : error ? (
        <View style={styles.errorCard}>
          <Text style={styles.errorText}>{error}</Text>
          <Pressable style={styles.retryBtn} onPress={() => loadFeed(feed)}>
            <Text style={styles.retryText}>Retry</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.list}>
          {items.map((item) => {
            const color = verdictColor(item.risk.verdict);
            return (
              <Pressable
                key={item.poolAddress}
                style={styles.poolCard}
                onPress={() => handleOpenPool(item)}
              >
                <View style={styles.poolHeader}>
                  <View style={styles.poolMeta}>
                    <Text style={styles.poolName}>{item.poolName}</Text>
                    <Text style={styles.poolSub}>
                      {item.metrics.dexName} · Liq {formatUsd(item.metrics.reserveUsd)}
                    </Text>
                  </View>
                  <View style={[styles.pill, { borderColor: color }]}>
                    <Text style={[styles.pillText, { color }]}>
                      {item.risk.score} · {verdictLabel(item.risk.verdict)}
                    </Text>
                  </View>
                </View>
                <View style={styles.poolStats}>
                  <Text style={styles.statText}>Price: {formatUsd(item.metrics.priceUsd)}</Text>
                  <Text style={styles.statText}>24h Vol: {formatUsd(item.metrics.volume24hUsd)}</Text>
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
  scroll: { padding: 16, paddingBottom: 28 },
  title: { color: COLORS.text, fontSize: 22, fontWeight: '800' },
  subtitle: { color: COLORS.textMuted, fontSize: 13, marginTop: 4, marginBottom: 14 },
  toggleRow: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  toggleBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  toggleActive: { borderColor: COLORS.solanaGreen, backgroundColor: COLORS.surfaceAlt },
  toggleText: { color: COLORS.textMuted, fontWeight: '700', fontSize: 13 },
  toggleTextActive: { color: COLORS.solanaGreen },
  centerBox: { paddingVertical: 40, alignItems: 'center' },
  errorCard: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.danger,
    borderRadius: 14,
    padding: 16,
    gap: 10,
  },
  errorText: { color: COLORS.danger, fontSize: 13 },
  retryBtn: {
    alignSelf: 'flex-start',
    backgroundColor: COLORS.surfaceAlt,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
  },
  retryText: { color: COLORS.text, fontWeight: '700', fontSize: 12 },
  list: { gap: 10 },
  poolCard: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 14,
    padding: 14,
    gap: 8,
  },
  poolHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  poolMeta: { flex: 1, paddingRight: 8 },
  poolName: { color: COLORS.text, fontSize: 15, fontWeight: '800' },
  poolSub: { color: COLORS.textMuted, fontSize: 12, marginTop: 2 },
  pill: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    backgroundColor: COLORS.surfaceAlt,
  },
  pillText: { fontSize: 11, fontWeight: '800' },
  poolStats: { flexDirection: 'row', justifyContent: 'space-between' },
  statText: { color: COLORS.textMuted, fontSize: 12, fontWeight: '600' },
});
