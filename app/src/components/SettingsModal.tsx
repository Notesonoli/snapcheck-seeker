import React, { useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { getProxyBaseUrl } from '../lib/coingeckoClient';
import type { SolanaCluster } from '../lib/mwaClient';
import { COLORS } from '../theme';
import { CoinGeckoAttribution } from './CoinGeckoAttribution';

interface Props {
  visible: boolean;
  cluster: SolanaCluster;
  onChangeCluster: (cluster: SolanaCluster) => void;
  defaultCameraEnabled: boolean;
  onChangeDefaultCamera: (enabled: boolean) => void;
  hapticsEnabled: boolean;
  onChangeHaptics: (enabled: boolean) => void;
  onClearSavedData: () => void;
  onClose: () => void;
}

export function SettingsModal({
  visible,
  cluster,
  onChangeCluster,
  defaultCameraEnabled,
  onChangeDefaultCamera,
  hapticsEnabled,
  onChangeHaptics,
  onClearSavedData,
  onClose,
}: Props) {
  const [checkingProxy, setCheckingProxy] = useState(false);
  const [proxyStatus, setProxyStatus] = useState<string>('Not tested');

  async function handleCheckProxy() {
    setCheckingProxy(true);
    const start = Date.now();
    try {
      const res = await fetch(`${getProxyBaseUrl()}/api/health`);
      const ms = Date.now() - start;
      if (res.ok) {
        setProxyStatus(`Online · ${ms}ms`);
        if (hapticsEnabled) {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        }
      } else {
        setProxyStatus(`HTTP ${res.status}`);
      }
    } catch {
      setProxyStatus('Unreachable (CoinGecko failover active)');
    } finally {
      setCheckingProxy(false);
    }
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View>
              <Text style={styles.eyebrow}>PREFERENCES</Text>
              <Text style={styles.title}>SnapCheck Settings</Text>
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn}>
              <Text style={styles.closeText}>Done</Text>
            </Pressable>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.body}>
            <View style={styles.section}>
              <Text style={styles.sectionLabel}>SOLANA NETWORK</Text>
              <View style={styles.segmented}>
                {(['devnet', 'mainnet-beta'] as SolanaCluster[]).map((c) => (
                  <Pressable
                    key={c}
                    style={[styles.segBtn, cluster === c && styles.segActive]}
                    onPress={() => onChangeCluster(c)}
                  >
                    <Text style={[styles.segText, cluster === c && styles.segTextActive]}>
                      {c === 'devnet' ? 'Devnet' : 'Mainnet'}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            <View style={styles.section}>
              <Text style={styles.sectionLabel}>HARDWARE & FEEDBACK</Text>
              <View style={styles.switchRow}>
                <View style={styles.switchInfo}>
                  <Text style={styles.rowTitle}>Start Camera Automatically</Text>
                  <Text style={styles.rowSub}>
                    Turn off to launch in Battery Saver standby mode.
                  </Text>
                </View>
                <Switch
                  value={defaultCameraEnabled}
                  onValueChange={onChangeDefaultCamera}
                  trackColor={{ false: COLORS.surfaceAlt, true: COLORS.solanaGreenBg }}
                  thumbColor={defaultCameraEnabled ? COLORS.solanaGreen : COLORS.textMuted}
                />
              </View>

              <View style={styles.divider} />

              <View style={styles.switchRow}>
                <View style={styles.switchInfo}>
                  <Text style={styles.rowTitle}>Tactile Haptics</Text>
                  <Text style={styles.rowSub}>
                    Vibrate on QR scan verdicts and wallet signing.
                  </Text>
                </View>
                <Switch
                  value={hapticsEnabled}
                  onValueChange={onChangeHaptics}
                  trackColor={{ false: COLORS.surfaceAlt, true: COLORS.solanaGreenBg }}
                  thumbColor={hapticsEnabled ? COLORS.solanaGreen : COLORS.textMuted}
                />
              </View>
            </View>

            <View style={styles.section}>
              <Text style={styles.sectionLabel}>COINGECKO PROXY & WALLET TIPS</Text>
              <View style={styles.proxyRow}>
                <View style={styles.proxyInfo}>
                  <Text style={styles.rowTitle}>Cloudflare Proxy</Text>
                  <Text style={styles.rowSub} numberOfLines={1}>
                    {proxyStatus}
                  </Text>
                </View>
                <Pressable
                  style={styles.testBtn}
                  onPress={handleCheckProxy}
                  disabled={checkingProxy}
                >
                  {checkingProxy ? (
                    <ActivityIndicator size="small" color={COLORS.solanaGreen} />
                  ) : (
                    <Text style={styles.testBtnText}>Test</Text>
                  )}
                </Pressable>
              </View>
              <Text style={styles.tipText}>
                Supported MWA wallets: Phantom, Solflare, Seeker Seed Vault, and Solana Mobile Fake Wallet.
              </Text>
            </View>

            <Pressable
              style={({ pressed }) => [styles.dangerBtn, pressed && styles.pressed]}
              onPress={onClearSavedData}
            >
              <Text style={styles.dangerText}>Clear Recent Scans & Watchlist</Text>
            </Pressable>

            <Text style={styles.version}>SnapCheck Seeker · v1.0.8</Text>
            <CoinGeckoAttribution />
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
    justifyContent: 'center',
    padding: 16,
  },
  sheet: {
    backgroundColor: COLORS.bg,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    maxHeight: '86%',
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  eyebrow: {
    color: COLORS.solanaPurple,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1,
  },
  title: { color: COLORS.text, fontSize: 19, fontWeight: '900', marginTop: 2 },
  closeBtn: {
    backgroundColor: COLORS.surfaceAlt,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  closeText: { color: COLORS.solanaGreen, fontSize: 12.5, fontWeight: '800' },
  body: { padding: 16, gap: 14 },
  section: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    gap: 11,
  },
  sectionLabel: {
    color: COLORS.textMuted,
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  segmented: {
    flexDirection: 'row',
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 11,
    padding: 3,
    gap: 4,
  },
  segBtn: { flex: 1, paddingVertical: 9, borderRadius: 8, alignItems: 'center' },
  segActive: {
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.solanaPurple,
  },
  segText: { color: COLORS.textMuted, fontSize: 12.5, fontWeight: '800' },
  segTextActive: { color: COLORS.text },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  switchInfo: { flex: 1 },
  rowTitle: { color: COLORS.text, fontSize: 13.5, fontWeight: '800' },
  rowSub: { color: COLORS.textMuted, fontSize: 11.5, marginTop: 2 },
  divider: { height: 1, backgroundColor: COLORS.border },
  proxyRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  proxyInfo: { flex: 1 },
  testBtn: {
    backgroundColor: COLORS.solanaGreenBg,
    borderWidth: 1,
    borderColor: COLORS.solanaGreen,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  testBtnText: { color: COLORS.solanaGreen, fontSize: 12, fontWeight: '800' },
  tipText: { color: COLORS.textMuted, fontSize: 11.5, lineHeight: 16 },
  dangerBtn: {
    backgroundColor: COLORS.dangerBg,
    borderWidth: 1,
    borderColor: COLORS.danger,
    borderRadius: 13,
    paddingVertical: 12,
    alignItems: 'center',
  },
  pressed: { opacity: 0.78 },
  dangerText: { color: COLORS.danger, fontSize: 13, fontWeight: '800' },
  version: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: '700',
    textAlign: 'center',
  },
});
