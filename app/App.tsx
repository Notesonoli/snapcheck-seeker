import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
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

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
        <StatusBar style="light" />
        <View style={styles.topBar}>
          <Text style={styles.brand}>SnapCheck</Text>
          <View style={styles.clusterTag}>
            <Text style={styles.clusterTagText}>
              {cluster === 'devnet' ? 'DEVNET' : 'MAINNET'}
            </Text>
          </View>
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
            {(
              [
                { key: 'scanner', label: 'Scanner' },
                { key: 'radar', label: 'Radar' },
                { key: 'wallet', label: 'Wallet' },
              ] as Array<{ key: TabKey; label: string }>
            ).map((item) => {
              const active = tab === item.key;
              return (
                <Pressable
                  key={item.key}
                  style={[styles.tabBtn, active && styles.tabBtnActive]}
                  onPress={() => setTab(item.key)}
                >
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
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  brand: { color: COLORS.text, fontSize: 18, fontWeight: '900', letterSpacing: 0.4 },
  clusterTag: {
    backgroundColor: COLORS.surfaceAlt,
    borderWidth: 1,
    borderColor: COLORS.solanaPurple,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  clusterTagText: { color: COLORS.solanaGreen, fontSize: 10, fontWeight: '800' },
  body: { flex: 1 },
  tabBar: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    backgroundColor: COLORS.surface,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 8,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  tabBtnActive: {
    backgroundColor: COLORS.surfaceAlt,
  },
  tabText: { color: COLORS.textMuted, fontWeight: '700', fontSize: 13 },
  tabTextActive: { color: COLORS.solanaGreen },
});
