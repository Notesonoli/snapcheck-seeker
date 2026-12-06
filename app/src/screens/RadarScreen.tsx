import React, { useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { CoinGeckoAttribution } from '../components/CoinGeckoAttribution';
import { SkeletonLoader } from '../components/SkeletonLoader';
import { fetchPoolRadar, type AnalyzedToken, type PoolRadarItem } from '../lib/coingeckoClient';
import {
  filterAndSortPools,
  type RadarRiskFilter,
  type RadarSortKey,
} from '../lib/radarFilters';
import {
  COLORS,
  formatPct,
  formatUsd,
  verdictBg,
  verdictColor,
  verdictLabel,
} from '../theme';

interface Props {
  watchlist: AnalyzedToken[];
  onSelectToken: (token: AnalyzedToken) => void;
}

const RISK_FILTERS: Array<{ key: RadarRiskFilter; label: string }> = [
  { key: 'ALL', label: 'All' },
  { key: 'SAFE', label: 'Low Risk' },
  { key: 'CAUTION', label: 'Caution' },
  { key: 'HIGH_RISK', label: 'High Risk' },
];

const SORT_OPTIONS: Array<{ key: RadarSortKey; label: string }> = [
  { key: 'score', label: 'Sort: Score' },
  { key: 'liquidity', label: 'Sort: Liq' },
  { key: 'volume', label: 'Sort: Vol' },
  { key: 'change', label: 'Sort: 24h %' },
];

const PoolCard = React.memo(function PoolCard({
  item,
  onPress,
}: {
  item: PoolRadarItem;
  onPress: (item: PoolRadarItem) => void;
}) {
  const color = verdictColor(item.risk.verdict);
  const bg = verdictBg(item.risk.verdict);
  const pctPositive = item.metrics.priceChange24hPct >= 0;
  const totalTx = item.metrics.buys24h + item.metrics.sells24h;
  const buyFlex = totalTx > 0 ? Math.max(item.metrics.buys24h, 1) : 1;
  const sellFlex = totalTx > 0 ? Math.max(item.metrics.sells24h, 1) : 1;

  return (
    <Pressable
      style={({ pressed }) => [styles.poolCard, pressed && styles.pressed]}
      onPress={() => onPress(item)}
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
});

export function RadarScreen({ watchlist, onSelectToken }: Props) {
  const [feed, setFeed] = useState<'trending' | 'new-pools' | 'watchlist'>('trending');
  const [items, setItems] = useState<PoolRadarItem[]>([]);
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [riskFilter, setRiskFilter] = useState<RadarRiskFilter>('ALL');
  const [sortBy, setSortBy] = useState<RadarSortKey>('score');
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
    if (feed === 'trending' || feed === 'new-pools') {
      loadFeed(feed);
    }
  }, [feed, loadFeed]);

  const sourcePools: PoolRadarItem[] = useMemo(() => {
    if (feed === 'watchlist') {
      return watchlist.map((w) => ({
        poolAddress: w.metrics.address,
        poolName: `${w.metrics.symbol} / USD`,
        baseTokenAddress: w.metrics.address,
        metrics: w.metrics,
        risk: w.risk,
      }));
    }
    return items;
  }, [feed, items, watchlist]);

  const filteredPools = useMemo(
    () => filterAndSortPools(sourcePools, { query: deferredQuery, riskFilter, sortBy }),
    [sourcePools, deferredQuery, riskFilter, sortBy]
  );

  const handleOpenPool = useCallback(
    (item: PoolRadarItem) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      onSelectToken({ metrics: item.metrics, risk: item.risk });
    },
    [onSelectToken]
  );

  const renderItem = useCallback(
    ({ item }: { item: PoolRadarItem }) => <PoolCard item={item} onPress={handleOpenPool} />,
    [handleOpenPool]
  );

  const keyExtractor = useCallback((item: PoolRadarItem) => item.poolAddress, []);

  return (
    <View style={styles.screen}>
      <View style={styles.controlsHeader}>
        <View style={styles.headerRow}>
          <View style={styles.headerLeft}>
            <Text style={styles.eyebrow}>LIVE SOLANA POOLS</Text>
            <Text style={styles.title}>Onchain Pool Radar</Text>
          </View>
          {!loading && filteredPools.length > 0 && (
            <View style={styles.countPill}>
              <Text style={styles.countText}>{filteredPools.length} shown</Text>
            </View>
          )}
        </View>

        <View style={styles.segmented}>
          <Pressable
            style={[styles.segBtn, feed === 'trending' && styles.segActive]}
            onPress={() => setFeed('trending')}
          >
            <Text style={[styles.segText, feed === 'trending' && styles.segTextActive]}>
              🔥 Trending
            </Text>
          </Pressable>
          <Pressable
            style={[styles.segBtn, feed === 'new-pools' && styles.segActive]}
            onPress={() => setFeed('new-pools')}
          >
            <Text style={[styles.segText, feed === 'new-pools' && styles.segTextActive]}>
              ✦ New
            </Text>
          </Pressable>
          <Pressable
            style={[styles.segBtn, feed === 'watchlist' && styles.segActive]}
            onPress={() => setFeed('watchlist')}
          >
            <Text style={[styles.segText, feed === 'watchlist' && styles.segTextActive]}>
              ★ Saved ({watchlist.length})
            </Text>
          </Pressable>
        </View>

        <View style={styles.searchWrap}>
          <TextInput
            style={styles.searchInput}
            value={query}
            onChangeText={setQuery}
            placeholder="Filter by symbol, DEX, or mint..."
            placeholderTextColor={COLORS.textMuted}
            autoCapitalize="none"
            autoCorrect={false}
          />
          {query.length > 0 && (
            <Pressable onPress={() => setQuery('')} style={styles.clearBtn}>
              <Text style={styles.clearText}>×</Text>
            </Pressable>
          )}
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          overScrollMode="never"
          contentContainerStyle={styles.chipsStrip}
        >
          {RISK_FILTERS.map((rf) => {
            const active = riskFilter === rf.key;
            return (
              <Pressable
                key={rf.key}
                style={[styles.filterChip, active && styles.filterChipActive]}
                onPress={() => setRiskFilter(rf.key)}
              >
                <Text style={[styles.filterText, active && styles.filterTextActive]}>
                  {rf.label}
                </Text>
              </Pressable>
            );
          })}
          <View style={styles.chipDivider} />
          {SORT_OPTIONS.map((so) => {
            const active = sortBy === so.key;
            return (
              <Pressable
                key={so.key}
                style={[styles.filterChip, active && styles.sortChipActive]}
                onPress={() => setSortBy(so.key)}
              >
                <Text style={[styles.filterText, active && styles.sortTextActive]}>
                  {so.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {loading && feed !== 'watchlist' ? (
        <View style={styles.statePad}>
          <SkeletonLoader count={4} />
        </View>
      ) : error && feed !== 'watchlist' ? (
        <View style={styles.statePad}>
          <View style={styles.errorCard}>
            <Text style={styles.errorText}>{error}</Text>
            <Pressable
              style={({ pressed }) => [styles.retryBtn, pressed && styles.pressed]}
              onPress={() => loadFeed(feed)}
            >
              <Text style={styles.retryText}>Retry Feed</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <FlatList
          data={filteredPools}
          keyExtractor={keyExtractor}
          renderItem={renderItem}
          contentContainerStyle={styles.listContent}
          initialNumToRender={7}
          maxToRenderPerBatch={6}
          windowSize={5}
          removeClippedSubviews
          overScrollMode="never"
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            feed !== 'watchlist' ? (
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => loadFeed(feed, true)}
                tintColor={COLORS.solanaGreen}
              />
            ) : undefined
          }
          ListEmptyComponent={
            <View style={styles.emptyCard}>
              <Text style={styles.emptyTitle}>
                {feed === 'watchlist' ? 'No Saved Tokens Yet' : 'No Matching Pools'}
              </Text>
              <Text style={styles.emptyBody}>
                {feed === 'watchlist'
                  ? 'Tap ☆ Save on any token report to track it here.'
                  : 'Try clearing your search or switching the risk filter.'}
              </Text>
            </View>
          }
          ListFooterComponent={<CoinGeckoAttribution />}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  controlsHeader: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 6,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    backgroundColor: COLORS.bg,
  },
  statePad: { padding: 16 },
  listContent: { padding: 16, paddingBottom: 30 },
  pressed: { opacity: 0.78 },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    marginBottom: 10,
  },
  headerLeft: { flex: 1 },
  eyebrow: {
    color: COLORS.solanaGreen,
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: 1.1,
    marginBottom: 3,
  },
  title: { color: COLORS.text, fontSize: 22, fontWeight: '900', letterSpacing: -0.3 },
  countPill: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  countText: { color: COLORS.textSecondary, fontSize: 11, fontWeight: '700' },
  segmented: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 4,
    gap: 4,
    marginBottom: 9,
  },
  segBtn: { flex: 1, paddingVertical: 9, borderRadius: 9, alignItems: 'center' },
  segActive: {
    backgroundColor: COLORS.surfaceAlt,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
  },
  segText: { color: COLORS.textMuted, fontWeight: '800', fontSize: 12 },
  segTextActive: { color: COLORS.solanaGreen },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    marginBottom: 9,
  },
  searchInput: {
    flex: 1,
    color: COLORS.text,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
  },
  clearBtn: { paddingHorizontal: 12, paddingVertical: 7 },
  clearText: { color: COLORS.textMuted, fontSize: 18, fontWeight: '700' },
  chipsStrip: { gap: 7, paddingBottom: 6, alignItems: 'center' },
  filterChip: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  filterChipActive: {
    backgroundColor: COLORS.solanaGreenBg,
    borderColor: COLORS.solanaGreen,
  },
  sortChipActive: {
    backgroundColor: COLORS.solanaPurpleBg,
    borderColor: COLORS.solanaPurple,
  },
  filterText: { color: COLORS.textMuted, fontSize: 11.5, fontWeight: '700' },
  filterTextActive: { color: COLORS.solanaGreen },
  sortTextActive: { color: COLORS.text },
  chipDivider: { width: 1, height: 16, backgroundColor: COLORS.borderStrong, marginHorizontal: 2 },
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
  emptyCard: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 16,
    padding: 22,
    alignItems: 'center',
    gap: 6,
  },
  emptyTitle: { color: COLORS.text, fontSize: 15, fontWeight: '800' },
  emptyBody: { color: COLORS.textMuted, fontSize: 12.5, textAlign: 'center' },
  poolCard: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 16,
    padding: 14,
    gap: 10,
    marginBottom: 10,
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
