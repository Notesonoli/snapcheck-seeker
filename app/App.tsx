import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as Haptics from 'expo-haptics';
import * as Notifications from 'expo-notifications';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import type { AnalyzedToken } from './src/lib/coingeckoClient';
import type { ConnectedWalletSession, SolanaCluster } from './src/lib/mwaClient';
import { RadarScreen } from './src/screens/RadarScreen';
import { ScannerScreen } from './src/screens/ScannerScreen';
import { TokenDetailScreen } from './src/screens/TokenDetailScreen';
import { WalletAuditScreen } from './src/screens/WalletAuditScreen';
import { COLORS } from './src/theme';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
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

  function openToken(token: AnalyzedToken, payNote?: string) {
    setSelectedToken({ token, payNote });
  }

  function handleSwitchTab(next: TabKey) {
    if (next === tab) return;
    Haptics.selectionAsync().catch(() => {});
    setTab(next);
  }

  function handleToggleCluster() {
    Haptics.selectionAsync().catch(() => {});
    setCluster((prev) => (prev === 'devnet' ? 'mainnet-beta' : 'devnet'));
  }

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
        <StatusBar style="light" />
        <View style={styles.topBar}>
          <View style={styles.brandGroup}>
            <View style={styles.emblem}>
              <View style={styles.emblemCore} />
            </View>
            <View>
              <View style={styles.brandRow}>
                <Text style={styles.brand}>SnapCheck</Text>
                <View style={styles.seekerBadge}>
                  <Text style={styles.seekerBadgeText}>SEEKER</Text>
                </View>
              </View>
            </View>
          </View>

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
        </View>

        <View style={styles.body}>
          {selectedToken ? (
            <TokenDetailScreen
              token={selectedToken.token}
              solanaPayNote={selectedToken.payNote}
              cluster={cluster}
              authToken={walletSession?.authToken}
              onBack={() => setSelectedToken(null)}
            />
          ) : tab === 'scanner' ? (
            <ScannerScreen onSelectToken={openToken} />
          ) : tab === 'radar' ? (
            <RadarScreen onSelectToken={(t) => openToken(t)} />
          ) : (
            <WalletAuditScreen
              cluster={cluster}
              onChangeCluster={setCluster}
              session={walletSession}
              onChangeSession={setWalletSession}
              onSelectToken={(t) => openToken(t)}
            />
          )}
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
  clusterDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  clusterTagText: {
    color: COLORS.textSecondary,
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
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
