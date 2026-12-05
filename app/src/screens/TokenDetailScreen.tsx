import React, { useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import * as Notifications from 'expo-notifications';
import { CoinGeckoAttribution } from '../components/CoinGeckoAttribution';
import type { AnalyzedToken } from '../lib/coingeckoClient';
import { signAndSendAuditMemo, type SolanaCluster } from '../lib/mwaClient';
import { COLORS, formatUsd, shortenAddress, verdictColor, verdictLabel } from '../theme';

interface Props {
  token: AnalyzedToken;
  solanaPayNote?: string;
  cluster: SolanaCluster;
  authToken?: string;
  onBack: () => void;
}

export function TokenDetailScreen({ token, solanaPayNote, cluster, authToken, onBack }: Props) {
  const [signing, setSigning] = useState(false);
  const [txResult, setTxResult] = useState<{ signature: string; explorerUrl: string } | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [actionErr, setActionErr] = useState<string | null>(null);

  const { metrics, risk } = token;
  const accent = verdictColor(risk.verdict);

  async function handleLocalAlert() {
    setActionErr(null);
    setActionMsg(null);
    const { status } = await Notifications.requestPermissionsAsync();
    if (status !== 'granted') {
      setActionErr('Notification permission was denied.');
      return;
    }

    await Notifications.scheduleNotificationAsync({
      content: {
        title: `SnapCheck Radar: ${metrics.symbol} (${risk.score}/100)`,
        body: `Monitoring ${metrics.symbol} at ${formatUsd(metrics.priceUsd)} · Liquidity ${formatUsd(metrics.reserveUsd)}.`,
      },
      trigger: null,
    });
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setActionMsg(`Local push alert triggered for ${metrics.symbol}.`);
  }

  async function handleSignMemo() {
    setSigning(true);
    setActionErr(null);
    setActionMsg(null);
    try {
      const res = await signAndSendAuditMemo(
        metrics.address,
        risk.score,
        risk.verdict,
        cluster,
        authToken
      );
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setTxResult(res);
      setActionMsg(`On-chain audit memo sent on ${cluster}.`);
    } catch (err) {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setActionErr(
        err instanceof Error
          ? err.message
          : 'Wallet signing failed. Ensure an MWA wallet (Fake Wallet / Phantom) is installed.'
      );
    } finally {
      setSigning(false);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.scroll}>
      <Pressable onPress={onBack} style={styles.backBtn}>
        <Text style={styles.backText}>← Back</Text>
      </Pressable>

      {solanaPayNote && (
        <View style={styles.payBanner}>
          <Text style={styles.payBannerText}>{solanaPayNote}</Text>
        </View>
      )}

      <View style={[styles.heroCard, { borderColor: accent }]}>
        <View style={styles.heroTop}>
          <View style={styles.heroTitleCol}>
            <Text style={styles.symbol}>{metrics.symbol}</Text>
            <Text style={styles.name}>{metrics.name}</Text>
            <Text style={styles.address}>{shortenAddress(metrics.address, 8)}</Text>
          </View>
          <View style={[styles.scoreBadge, { borderColor: accent }]}>
            <Text style={[styles.scoreNum, { color: accent }]}>{risk.score}</Text>
            <Text style={styles.scoreMax}>/ 100</Text>
          </View>
        </View>

        <View style={[styles.verdictPill, { backgroundColor: accent }]}>
          <Text style={styles.verdictText}>{verdictLabel(risk.verdict)}</Text>
        </View>
      </View>

      <View style={styles.statsGrid}>
        <View style={styles.statBox}>
          <Text style={styles.statLabel}>Price (USD)</Text>
          <Text style={styles.statValue}>{formatUsd(metrics.priceUsd)}</Text>
        </View>
        <View style={styles.statBox}>
          <Text style={styles.statLabel}>Pool Liquidity</Text>
          <Text style={styles.statValue}>{formatUsd(metrics.reserveUsd)}</Text>
        </View>
        <View style={styles.statBox}>
          <Text style={styles.statLabel}>24h Volume</Text>
          <Text style={styles.statValue}>{formatUsd(metrics.volume24hUsd)}</Text>
        </View>
        <View style={styles.statBox}>
          <Text style={styles.statLabel}>FDV</Text>
          <Text style={styles.statValue}>{formatUsd(metrics.fdvUsd)}</Text>
        </View>
        <View style={styles.statBox}>
          <Text style={styles.statLabel}>24h Swaps (B/S)</Text>
          <Text style={styles.statValue}>
            {metrics.buys24h} / {metrics.sells24h}
          </Text>
        </View>
        <View style={styles.statBox}>
          <Text style={styles.statLabel}>Top DEX</Text>
          <Text style={styles.statValue}>{metrics.dexName}</Text>
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Risk Diagnostics</Text>
        {risk.flags.map((flag, idx) => {
          const color =
            flag.severity === 'danger'
              ? COLORS.danger
              : flag.severity === 'warn'
                ? COLORS.caution
                : COLORS.solanaGreen;
          return (
            <View key={`${flag.label}-${idx}`} style={styles.flagRow}>
              <View style={[styles.flagDot, { backgroundColor: color }]} />
              <View style={styles.flagTextCol}>
                <Text style={[styles.flagLabel, { color }]}>{flag.label}</Text>
                <Text style={styles.flagDetail}>{flag.detail}</Text>
              </View>
            </View>
          );
        })}
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Phone & Solana Actions</Text>
        <Pressable style={styles.secondaryAction} onPress={handleLocalAlert}>
          <Text style={styles.secondaryActionText}>Trigger Local Android Risk Alert</Text>
        </Pressable>

        <Pressable
          style={[styles.primaryAction, signing && styles.disabled]}
          onPress={handleSignMemo}
          disabled={signing}
        >
          {signing ? (
            <ActivityIndicator color="#0B0E14" />
          ) : (
            <Text style={styles.primaryActionText}>
              Sign On-Chain Audit Memo ({cluster === 'devnet' ? 'Devnet' : 'Mainnet'})
            </Text>
          )}
        </Pressable>

        {actionMsg && <Text style={styles.successMsg}>{actionMsg}</Text>}
        {actionErr && <Text style={styles.errorMsg}>{actionErr}</Text>}

        {txResult && (
          <Pressable
            style={styles.explorerBtn}
            onPress={() => Linking.openURL(txResult.explorerUrl)}
          >
            <Text style={styles.explorerText}>
              View Memo Tx on Solana Explorer ({shortenAddress(txResult.signature, 6)})
            </Text>
          </Pressable>
        )}
      </View>

      <CoinGeckoAttribution />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: 16, paddingBottom: 28 },
  backBtn: { marginBottom: 10 },
  backText: { color: COLORS.solanaGreen, fontSize: 15, fontWeight: '700' },
  payBanner: {
    backgroundColor: 'rgba(153, 69, 255, 0.16)',
    borderColor: COLORS.solanaPurple,
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    marginBottom: 12,
  },
  payBannerText: { color: COLORS.text, fontSize: 12, fontWeight: '700' },
  heroCard: {
    backgroundColor: COLORS.surface,
    borderWidth: 1.5,
    borderRadius: 16,
    padding: 16,
    marginBottom: 14,
  },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  heroTitleCol: { flex: 1, paddingRight: 10 },
  symbol: { color: COLORS.text, fontSize: 24, fontWeight: '900' },
  name: { color: COLORS.textMuted, fontSize: 14, marginTop: 2 },
  address: { color: COLORS.textMuted, fontSize: 12, marginTop: 4, fontFamily: 'monospace' },
  scoreBadge: {
    width: 78,
    height: 78,
    borderRadius: 39,
    borderWidth: 3,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.surfaceAlt,
  },
  scoreNum: { fontSize: 24, fontWeight: '900' },
  scoreMax: { color: COLORS.textMuted, fontSize: 10, fontWeight: '700' },
  verdictPill: {
    alignSelf: 'flex-start',
    marginTop: 12,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
  },
  verdictText: { color: '#0B0E14', fontWeight: '900', fontSize: 12 },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 14,
  },
  statBox: {
    width: '48.8%',
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    padding: 12,
  },
  statLabel: { color: COLORS.textMuted, fontSize: 11, fontWeight: '700' },
  statValue: { color: COLORS.text, fontSize: 16, fontWeight: '800', marginTop: 4 },
  card: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 16,
    padding: 14,
    marginBottom: 14,
    gap: 10,
  },
  sectionTitle: {
    color: COLORS.textMuted,
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  flagRow: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  flagDot: { width: 9, height: 9, borderRadius: 5, marginTop: 5 },
  flagTextCol: { flex: 1 },
  flagLabel: { fontSize: 13, fontWeight: '800' },
  flagDetail: { color: COLORS.textMuted, fontSize: 12, marginTop: 2, lineHeight: 17 },
  secondaryAction: {
    backgroundColor: COLORS.surfaceAlt,
    borderWidth: 1,
    borderColor: COLORS.solanaPurple,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  secondaryActionText: { color: COLORS.text, fontWeight: '700', fontSize: 13 },
  primaryAction: {
    backgroundColor: COLORS.solanaGreen,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
  },
  disabled: { opacity: 0.6 },
  primaryActionText: { color: '#0B0E14', fontWeight: '800', fontSize: 14 },
  successMsg: { color: COLORS.solanaGreen, fontSize: 12, fontWeight: '700' },
  errorMsg: { color: COLORS.danger, fontSize: 12, fontWeight: '600' },
  explorerBtn: {
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: COLORS.solanaGreen,
  },
  explorerText: { color: COLORS.solanaGreen, fontSize: 12, fontWeight: '700', textAlign: 'center' },
});
