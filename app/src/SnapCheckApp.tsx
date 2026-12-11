import React, { useCallback, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as Haptics from 'expo-haptics';
import * as Notifications from 'expo-notifications';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { FadeSlideView } from './components/FadeSlideView';
import { SettingsModal } from './components/SettingsModal';
import { ToastBanner } from './components/ToastBanner';
import type { AnalyzedToken } from './lib/coingeckoClient';
import type { ConnectedWalletSession, SolanaCluster } from './lib/mwaClient';
import { RadarScreen } from './screens/RadarScreen';
import { ScannerScreen } from './screens/ScannerScreen';
import { TokenDetailScreen } from './screens/TokenDetailScreen';
import { WalletAuditScreen } from './screens/WalletAuditScreen';
import { COLORS } from './theme';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

type TabKey = 'scanner' | 'radar' | 'wallet';

const TABS: Array<{ key: TabKey; icon: string; label: string }> = [
  { key: 'scanner', icon: '⌖', label: 'Scan' },
  { key: 'radar', icon: '◈', label: 'Radar' },
  { key: 'wallet', icon: '◎', label: 'Wallet' },
];

export default function App() {
  const [tab, setTab] = useState<TabKey>('scanner');
  const [selectedToken, setSelectedToken] = useState<{
    token: AnalyzedToken;
    payNote?: string;
  } | null>(null);
  const [cluster, setCluster] = useState<SolanaCluster>('devnet');
  const [walletSession, setWalletSession] = useState<ConnectedWalletSession | null>(null);
  const [recentScans, setRecentScans] = useState<AnalyzedToken[]>([]);
  const [watchlist, setWatchlist] = useState<AnalyzedToken[]>([]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [defaultCameraEnabled, setDefaultCameraEnabled] = useState(true);
  const [hapticsEnabled, setHapticsEnabled] = useState(true);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((message: string) => {
    if (toastTimer.current) {
      clearTimeout(toastTimer.current);
    }
    setToastMessage(message);
    toastTimer.current = setTimeout(() => {
      setToastMessage(null);
    }, 2200);
  }, []);

  function openToken(token: AnalyzedToken, payNote?: string) {
    setRecentScans((prev) =>
      [token, ...prev.filter((item) => item.metrics.address !== token.metrics.address)].slice(0, 6)
    );
    setSelectedToken({ token, payNote });
  }

  function handleToggleWatchlist(token: AnalyzedToken) {
    if (hapticsEnabled) Haptics.selectionAsync().catch(() => {});
    setWatchlist((prev) => {
      const exists = prev.some((item) => item.metrics.address === token.metrics.address);
      if (exists) {
        showToast(`Removed ${token.metrics.symbol} from Watchlist`);
        return prev.filter((item) => item.metrics.address !== token.metrics.address);
      }
      showToast(`Saved ${token.metrics.symbol} to Watchlist`);
      return [token, ...prev];
    });
  }

  function handleUpdateToken(updated: AnalyzedToken) {
    setSelectedToken((prev) =>
      prev && prev.token.metrics.address === updated.metrics.address
        ? { ...prev, token: updated }
        : prev
    );
    setRecentScans((prev) =>
      prev.map((item) => (item.metrics.address === updated.metrics.address ? updated : item))
    );
    setWatchlist((prev) =>
      prev.map((item) => (item.metrics.address === updated.metrics.address ? updated : item))
    );
  }

  function handleSwitchTab(next: TabKey) {
    if (next === tab) return;
    if (hapticsEnabled) Haptics.selectionAsync().catch(() => {});
    setTab(next);
  }

  function handleToggleCluster() {
    if (hapticsEnabled) Haptics.selectionAsync().catch(() => {});
    setCluster((prev) => {
      const next = prev === 'devnet' ? 'mainnet-beta' : 'devnet';
      showToast(`Switched to ${next === 'devnet' ? 'Solana Devnet' : 'Solana Mainnet'}`);
      return next;
    });
  }

  function handleClearSavedData() {
    setRecentScans([]);
    setWatchlist([]);
    setSettingsOpen(false);
    showToast('Cleared recent scans & watchlist');
  }

  const isSelectedWatched = selectedToken
    ? watchlist.some((item) => item.metrics.address === selectedToken.token.metrics.address)
    : false;

  const viewKey = selectedToken ? `detail-${selectedToken.token.metrics.address}` : `tab-${tab}`;

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
        <StatusBar style="light" />
        <View style={styles.topBar}>
          <View style={styles.brandGroup}>
            <View style={styles.emblem}>
              <View style={styles.emblemCore} />
            </View>
            <View style={styles.brandRow}>
              <Text style={styles.brand}>SnapCheck</Text>
              <View style={styles.seekerBadge}>
                <Text style={styles.seekerBadgeText}>SEEKER</Text>
              </View>
            </View>
          </View>

          <View style={styles.topRight}>
            <Pressable
              onPress={handleToggleCluster}
              style={({ pressed }) => [styles.clusterTag, pressed && styles.pressed]}
            >
              <View
                style={[
                  styles.clusterDot,
                  { backgroundColor: cluster === 'devnet' ? COLORS.caution : COLORS.solanaGreen },
                ]}
              />
              <Text style={styles.clusterTagText}>
                {cluster === 'devnet' ? 'DEVNET' : 'MAINNET'}
              </Text>
            </Pressable>

            <Pressable
              onPress={() => setSettingsOpen(true)}
              style={({ pressed }) => [styles.gearBtn, pressed && styles.pressed]}
              accessibilityLabel="Settings"
            >
              <Text style={styles.gearIcon}>⚙</Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.body}>
          <FadeSlideView key={viewKey}>
            {selectedToken ? (
              <TokenDetailScreen
                token={selectedToken.token}
                solanaPayNote={selectedToken.payNote}
                cluster={cluster}
                authToken={walletSession?.authToken}
                isWatched={isSelectedWatched}
                onToggleWatchlist={() => handleToggleWatchlist(selectedToken.token)}
                onUpdateToken={handleUpdateToken}
                onNotify={showToast}
                onBack={() => setSelectedToken(null)}
              />
            ) : tab === 'scanner' ? (
              <ScannerScreen
                recentScans={recentScans}
                defaultCameraEnabled={defaultCameraEnabled}
                hapticsEnabled={hapticsEnabled}
                onNotify={showToast}
                onSelectToken={openToken}
              />
            ) : tab === 'radar' ? (
              <RadarScreen
                watchlist={watchlist}
                onSelectToken={(t) => openToken(t)}
              />
            ) : (
              <WalletAuditScreen
                cluster={cluster}
                onChangeCluster={setCluster}
                session={walletSession}
                onChangeSession={setWalletSession}
                onSelectToken={(t) => openToken(t)}
              />
            )}
          </FadeSlideView>
        </View>

        {!selectedToken && (
          <View style={styles.tabBar}>
            {TABS.map((item) => {
              const active = tab === item.key;
              return (
                <Pressable
                  key={item.key}
                  style={({ pressed }) => [
                    styles.tabBtn,
                    active && styles.tabBtnActive,
                    pressed && styles.pressed,
                  ]}
                  onPress={() => handleSwitchTab(item.key)}
                >
                  <Text style={[styles.tabIcon, active && styles.tabTextActive]}>
                    {item.icon}
                  </Text>
                  <Text style={[styles.tabText, active && styles.tabTextActive]}>
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        )}

        <SettingsModal
          visible={settingsOpen}
          cluster={cluster}
          onChangeCluster={setCluster}
          defaultCameraEnabled={defaultCameraEnabled}
          onChangeDefaultCamera={setDefaultCameraEnabled}
          hapticsEnabled={hapticsEnabled}
          onChangeHaptics={setHapticsEnabled}
          onClearSavedData={handleClearSavedData}
          onClose={() => setSettingsOpen(false)}
        />

        <ToastBanner message={toastMessage} />
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },
  pressed: { opacity: 0.78 },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    backgroundColor: COLORS.bg,
  },
  brandGroup: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  emblem: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: COLORS.solanaGreen,
    backgroundColor: COLORS.solanaGreenBg,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emblemCore: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: COLORS.solanaGreen,
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  brand: { color: COLORS.text, fontSize: 18, fontWeight: '900', letterSpacing: 0.3 },
  seekerBadge: {
    backgroundColor: COLORS.solanaPurpleBg,
    borderColor: COLORS.solanaPurple,
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  seekerBadgeText: {
    color: COLORS.text,
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  topRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  clusterTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  clusterDot: { width: 6, height: 6, borderRadius: 3 },
  clusterTagText: {
    color: COLORS.textSecondary,
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  gearBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    justifyContent: 'center',
    alignItems: 'center',
  },
  gearIcon: { color: COLORS.textSecondary, fontSize: 15, fontWeight: '800' },
  body: { flex: 1 },
  tabBar: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    backgroundColor: COLORS.surface,
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 8,
  },
  tabBtn: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  tabBtnActive: {
    backgroundColor: COLORS.surfaceAlt,
    borderColor: COLORS.borderStrong,
  },
  tabIcon: { color: COLORS.textMuted, fontSize: 15, fontWeight: '800' },
  tabText: { color: COLORS.textMuted, fontWeight: '800', fontSize: 13 },
  tabTextActive: { color: COLORS.solanaGreen },
});
