import React, { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import * as Notifications from 'expo-notifications';
import { CoinGeckoAttribution } from '../components/CoinGeckoAttribution';
import { ScoreRing } from '../components/ScoreRing';
import type { AnalyzedToken } from '../lib/coingeckoClient';
import { signAndSendAuditMemo, type SolanaCluster } from '../lib/mwaClient';
import {
  COLORS,
  formatPct,
  formatRatio,
  formatUsd,
  shortenAddress,
  verdictColor,
} from '../theme';

interface Props {
  token: AnalyzedToken;
  solanaPayNote?: string;
  cluster: SolanaCluster;
  authToken?: string;
  onBack: () => void;
}

export function TokenDetailScreen({ token, solanaPayNote, cluster, authToken, onBack }: Props) {
  const [signing, setSigning] = useState(false);
  const [copied, setCopied] = useState(false);
  const [txResult, setTxResult] = useState<{ signature: string; explorerUrl: string } | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [actionErr, setActionErr] = useState<string | null>(null);

  const { metrics, risk } = token;
  const accent = verdictColor(risk.verdict);
  const totalTx = metrics.buys24h + metrics.sells24h;
  const buyPct = totalTx > 0 ? Math.round((metrics.buys24h / totalTx) * 100) : 50;
  const sellPct = 100 - buyPct;
  const pctPositive = metrics.priceChange24hPct >= 0;

  async function handleCopyAddress() {
    await Clipboard.setStringAsync(metrics.address);
    await Haptics.selectionAsync();
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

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
      setActionMsg(`On-chain audit memo confirmed on ${cluster}.`);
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
      <Pressable
        onPress={onBack}
        style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}
      >
        <Text style={styles.backText}>← Back to Radar</Text>
      </Pressable>

      {solanaPayNote && (
        <View style={styles.payBanner}>
          <Text style={styles.payBannerText}>⚡ {solanaPayNote}</Text>
        </View>
      )}

      <View style={[styles.heroCard, { borderColor: `${accent}66` }]}>
        <View style={styles.heroHeader}>
          {token.imageUrl ? (
            <Image source={{ uri: token.imageUrl }} style={styles.avatarImg} />
          ) : (
            <View style={[styles.avatarFallback, { borderColor: accent }]}>
              <Text style={styles.avatarInitial}>{metrics.symbol.slice(0, 3)}</Text>
            </View>
          )}

          <View style={styles.heroTitleCol}>
            <View style={styles.symbolRow}>
              <Text style={styles.symbol}>{metrics.symbol}</Text>
              <View
                style={[
                  styles.changeBadge,
                  {
                    backgroundColor: pctPositive ? COLORS.solanaGreenBg : COLORS.dangerBg,
                    borderColor: pctPositive ? COLORS.solanaGreen : COLORS.danger,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.changeText,
                    { color: pctPositive ? COLORS.solanaGreen : COLORS.danger },
                  ]}
                >
                  {formatPct(metrics.priceChange24hPct)}
                </Text>
              </View>
            </View>
            <Text style={styles.name} numberOfLines={1}>
              {metrics.name}
            </Text>
            <Pressable
              onPress={handleCopyAddress}
              style={({ pressed }) => [styles.addrPill, pressed && styles.pressed]}
            >
              <Text style={styles.address}>{shortenAddress(metrics.address, 7)}</Text>
              <Text style={styles.copyTag}>{copied ? '✓ Copied' : 'Copy'}</Text>
            </Pressable>
          </View>
        </View>

        <ScoreRing score={risk.score} verdict={risk.verdict} />
      </View>

      <View style={styles.statsGrid}>
        <View style={styles.statBox}>
          <Text style={styles.statLabel}>PRICE (USD)</Text>
          <Text style={styles.statValue}>{formatUsd(metrics.priceUsd)}</Text>
        </View>
        <View style={styles.statBox}>
          <Text style={styles.statLabel}>POOL LIQUIDITY</Text>
          <Text style={styles.statValue}>{formatUsd(metrics.reserveUsd)}</Text>
        </View>
        <View style={styles.statBox}>
          <Text style={styles.statLabel}>24H VOLUME</Text>
          <Text style={styles.statValue}>{formatUsd(metrics.volume24hUsd)}</Text>
        </View>
        <View style={styles.statBox}>
          <Text style={styles.statLabel}>FDV</Text>
          <Text style={styles.statValue}>{formatUsd(metrics.fdvUsd)}</Text>
        </View>
        <View style={styles.statBox}>
          <Text style={styles.statLabel}>FDV / LIQUIDITY</Text>
          <Text style={styles.statValue}>{formatRatio(risk.fdvToLiquidityRatio)}</Text>
        </View>
        <View style={styles.statBox}>
          <Text style={styles.statLabel}>TOP DEX</Text>
          <Text style={styles.statValue} numberOfLines={1}>
            {metrics.dexName}
          </Text>
        </View>
      </View>

      <View style={styles.card}>
        <View style={styles.flowHeader}>
          <Text style={styles.sectionTitle}>24h Order Flow</Text>
          <Text style={styles.flowNumbers}>
            <Text style={{ color: COLORS.solanaGreen }}>{metrics.buys24h} Buys</Text>
            {'  ·  '}
            <Text style={{ color: COLORS.danger }}>{metrics.sells24h} Sells</Text>
          </Text>
        </View>
        <View style={styles.flowTrack}>
          <View style={[styles.flowBuys, { flex: Math.max(buyPct, 4) }]} />
          <View style={[styles.flowSells, { flex: Math.max(sellPct, 4) }]} />
        </View>
        <View style={styles.flowPctRow}>
          <Text style={styles.flowPctText}>{buyPct}% Buy Share</Text>
          <Text style={styles.flowPctText}>{sellPct}% Sell Share</Text>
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
          const bg =
            flag.severity === 'danger'
              ? COLORS.dangerBg
              : flag.severity === 'warn'
                ? COLORS.cautionBg
                : COLORS.solanaGreenBg;
          const badge =
            flag.severity === 'danger' ? 'RISK' : flag.severity === 'warn' ? 'WARN' : 'INFO';
          return (
            <View key={`${flag.label}-${idx}`} style={styles.flagCard}>
              <View style={styles.flagTop}>
                <View style={[styles.sevPill, { backgroundColor: bg, borderColor: color }]}>
                  <Text style={[styles.sevText, { color }]}>{badge}</Text>
                </View>
                <Text style={styles.flagLabel}>{flag.label}</Text>
              </View>
              <Text style={styles.flagDetail}>{flag.detail}</Text>
            </View>
          );
        })}
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Phone & Solana Actions</Text>
        <Pressable
          style={({ pressed }) => [styles.secondaryAction, pressed && styles.pressed]}
          onPress={handleLocalAlert}
        >
          <Text style={styles.secondaryActionText}>🔔 Trigger Local Android Risk Alert</Text>
        </Pressable>

        <Pressable
          style={({ pressed }) => [
            styles.primaryAction,
            signing && styles.disabled,
            pressed && styles.pressed,
          ]}
          onPress={handleSignMemo}
          disabled={signing}
        >
          {signing ? (
            <ActivityIndicator color="#06080D" />
          ) : (
            <Text style={styles.primaryActionText}>
              ✍ Sign On-Chain Audit Memo ({cluster === 'devnet' ? 'Devnet' : 'Mainnet'})
            </Text>
          )}
        </Pressable>

        {actionMsg && <Text style={styles.successMsg}>{actionMsg}</Text>}
        {actionErr && <Text style={styles.errorMsg}>{actionErr}</Text>}

        {txResult && (
          <Pressable
            style={({ pressed }) => [styles.explorerBtn, pressed && styles.pressed]}
            onPress={() => Linking.openURL(txResult.explorerUrl)}
          >
            <Text style={styles.explorerText}>
              View Memo Tx on Solana Explorer ({shortenAddress(txResult.signature, 6)}) ↗
            </Text>
          </Pressable>
        )}
      </View>

      <CoinGeckoAttribution />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: 16, paddingBottom: 30 },
  pressed: { opacity: 0.78 },
  backBtn: {
    alignSelf: 'flex-start',
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 999,
    paddingHorizontal: 13,
    paddingVertical: 6,
    marginBottom: 12,
  },
  backText: { color: COLORS.solanaGreen, fontSize: 13, fontWeight: '800' },
  payBanner: {
    backgroundColor: COLORS.solanaPurpleBg,
    borderColor: COLORS.solanaPurple,
    borderWidth: 1,
    borderRadius: 12,
    padding: 11,
    marginBottom: 12,
  },
  payBannerText: { color: COLORS.text, fontSize: 12.5, fontWeight: '700' },
  heroCard: {
    backgroundColor: COLORS.surface,
    borderWidth: 1.5,
    borderRadius: 20,
    padding: 16,
    marginBottom: 14,
  },
  heroHeader: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  avatarImg: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
  },
  avatarFallback: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 1.5,
    backgroundColor: COLORS.surfaceAlt,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarInitial: { color: COLORS.text, fontSize: 14, fontWeight: '900' },
  heroTitleCol: { flex: 1, gap: 3 },
  symbolRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  symbol: { color: COLORS.text, fontSize: 22, fontWeight: '900' },
  changeBadge: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  changeText: { fontSize: 11, fontWeight: '800', fontVariant: ['tabular-nums'] },
  name: { color: COLORS.textSecondary, fontSize: 13.5, fontWeight: '600' },
  addrPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  address: { color: COLORS.textMuted, fontSize: 11.5, fontFamily: 'monospace' },
  copyTag: { color: COLORS.solanaGreen, fontSize: 10.5, fontWeight: '800' },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 14,
  },
  statBox: {
    width: '48.7%',
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 14,
    padding: 13,
  },
  statLabel: {
    color: COLORS.textMuted,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  statValue: {
    color: COLORS.text,
    fontSize: 16.5,
    fontWeight: '900',
    marginTop: 4,
    fontVariant: ['tabular-nums'],
  },
  card: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 18,
    padding: 15,
    marginBottom: 14,
    gap: 10,
  },
  sectionTitle: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  flowHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  flowNumbers: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.textMuted,
    fontVariant: ['tabular-nums'],
  },
  flowTrack: {
    flexDirection: 'row',
    height: 9,
    borderRadius: 999,
    overflow: 'hidden',
    gap: 2,
  },
  flowBuys: { backgroundColor: COLORS.solanaGreen, borderRadius: 999 },
  flowSells: { backgroundColor: COLORS.danger, borderRadius: 999 },
  flowPctRow: { flexDirection: 'row', justifyContent: 'space-between' },
  flowPctText: { color: COLORS.textMuted, fontSize: 11, fontWeight: '700' },
  flagCard: {
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 11,
    gap: 5,
  },
  flagTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sevPill: {
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  sevText: { fontSize: 9.5, fontWeight: '900', letterSpacing: 0.5 },
  flagLabel: { color: COLORS.text, fontSize: 13.5, fontWeight: '800', flex: 1 },
  flagDetail: { color: COLORS.textMuted, fontSize: 12, lineHeight: 17 },
  secondaryAction: {
    backgroundColor: COLORS.surfaceAlt,
    borderWidth: 1,
    borderColor: COLORS.solanaPurple,
    borderRadius: 13,
    paddingVertical: 13,
    alignItems: 'center',
  },
  secondaryActionText: { color: COLORS.text, fontWeight: '800', fontSize: 13.5 },
  primaryAction: {
    backgroundColor: COLORS.solanaGreen,
    borderRadius: 13,
    paddingVertical: 14,
    alignItems: 'center',
  },
  disabled: { opacity: 0.6 },
  primaryActionText: { color: '#06080D', fontWeight: '900', fontSize: 14 },
  successMsg: { color: COLORS.solanaGreen, fontSize: 12, fontWeight: '700' },
  errorMsg: { color: COLORS.danger, fontSize: 12, fontWeight: '700' },
  explorerBtn: {
    backgroundColor: COLORS.solanaGreenBg,
    borderRadius: 11,
    padding: 11,
    borderWidth: 1,
    borderColor: COLORS.solanaGreen,
  },
  explorerText: { color: COLORS.solanaGreen, fontSize: 12, fontWeight: '800', textAlign: 'center' },
});
