import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { CoinGeckoAttribution } from '../components/CoinGeckoAttribution';
import { ScannerReticle } from '../components/ScannerReticle';
import { fetchAnalyzedToken, type AnalyzedToken } from '../lib/coingeckoClient';
import { parseSolanaInput } from '../lib/solanaParser';
import { COLORS, verdictBg, verdictColor } from '../theme';

interface Props {
  recentScans: AnalyzedToken[];
  defaultCameraEnabled: boolean;
  hapticsEnabled: boolean;
  onNotify?: (message: string) => void;
  onSelectToken: (token: AnalyzedToken, solanaPayNote?: string) => void;
}

const QUICK_SAMPLES = [
  { label: 'SOL', sub: 'Native', accent: '#14F195', address: 'So11111111111111111111111111111111111111112' },
  { label: 'USDC', sub: 'Stable', accent: '#38BDF8', address: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v' },
  { label: 'JUP', sub: 'DEX', accent: '#9945FF', address: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN' },
  { label: 'BONK', sub: 'Meme', accent: '#FFB020', address: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263' },
];

export function ScannerScreen({
  recentScans,
  defaultCameraEnabled,
  hapticsEnabled,
  onNotify,
  onSelectToken,
}: Props) {
  const [permission, requestPermission] = useCameraPermissions();
  const [cameraEnabled, setCameraEnabled] = useState(defaultCameraEnabled);
  const [torchOn, setTorchOn] = useState(false);
  const [scanPaused, setScanPaused] = useState(false);
  const [manualInput, setManualInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setCameraEnabled(defaultCameraEnabled);
    if (!defaultCameraEnabled) setTorchOn(false);
  }, [defaultCameraEnabled]);

  async function inspectRawInput(raw: string) {
    if (loading) return;
    setError(null);

    const parsed = parseSolanaInput(raw);
    if (parsed.kind === 'invalid') {
      if (hapticsEnabled) await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setError(parsed.reason);
      return;
    }

    setLoading(true);
    try {
      const analyzed = await fetchAnalyzedToken(parsed.lookupAddress);
      if (hapticsEnabled) {
        if (analyzed.risk.verdict === 'SAFE') {
          await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        } else if (analyzed.risk.verdict === 'CAUTION') {
          await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        } else {
          await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        }
      }

      const payNote =
        parsed.kind === 'solana_pay'
          ? `Solana Pay QR (${parsed.label || 'Transfer'}${parsed.amount ? ` · ${parsed.amount}` : ''})`
          : undefined;
      onSelectToken(analyzed, payNote);
    } catch (err) {
      if (hapticsEnabled) await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setError(err instanceof Error ? err.message : 'Failed to fetch token data.');
    } finally {
      setLoading(false);
    }
  }

  async function handleBarCodeScanned(result: BarcodeScanningResult) {
    if (!cameraEnabled || scanPaused || loading) return;
    setScanPaused(true);
    setManualInput(result.data);
    await inspectRawInput(result.data);
  }

  async function handlePaste() {
    const text = await Clipboard.getStringAsync();
    if (!text.trim()) {
      setError('Clipboard is empty.');
      return;
    }
    setManualInput(text.trim());
    onNotify?.('Pasted from clipboard');
    await inspectRawInput(text.trim());
  }

  function handleToggleCamera() {
    if (hapticsEnabled) Haptics.selectionAsync().catch(() => {});
    setCameraEnabled((prev) => {
      const next = !prev;
      if (!next) {
        setTorchOn(false);
        setScanPaused(false);
        onNotify?.('Camera turned off');
      } else {
        setScanPaused(false);
        onNotify?.('Camera turned on');
      }
      return next;
    });
  }

  return (
    <ScrollView
      contentContainerStyle={styles.scroll}
      keyboardShouldPersistTaps="handled"
      removeClippedSubviews
      overScrollMode="never"
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.headerRow}>
        <View style={styles.headerTextCol}>
          <Text style={styles.eyebrow}>REAL-TIME TOKEN SAFETY</Text>
          <Text style={styles.title}>QR Safety Radar</Text>
        </View>
        {permission?.granted && (
          <Pressable
            onPress={handleToggleCamera}
            style={({ pressed }) => [
              styles.camPowerPill,
              cameraEnabled ? styles.camPowerOn : styles.camPowerOff,
              pressed && styles.pressed,
            ]}
          >
            <View
              style={[
                styles.camPowerDot,
                { backgroundColor: cameraEnabled ? COLORS.solanaGreen : COLORS.textMuted },
              ]}
            />
            <Text
              style={[
                styles.camPowerText,
                { color: cameraEnabled ? COLORS.solanaGreen : COLORS.textSecondary },
              ]}
            >
              {cameraEnabled ? 'Camera ON' : 'Camera OFF'}
            </Text>
          </Pressable>
        )}
      </View>
      <Text style={styles.subtitle}>
        Scan a Solana Pay QR, token mint, or explorer URL for instant CoinGecko liquidity & rug diagnostics.
      </Text>

      <View style={styles.cameraCard}>
        {!permission?.granted ? (
          <View style={styles.permissionBox}>
            <View style={styles.permissionBadge}>
              <Text style={styles.permissionBadgeText}>CAMERA</Text>
            </View>
            <Text style={styles.permissionTitle}>Enable Camera for Live QR Scanning</Text>
            <Text style={styles.permissionBody}>
              Point at any Solana Pay or DEX QR code—or use Quick-Scan & Paste below right now.
            </Text>
            <Pressable
              style={({ pressed }) => [styles.primaryBtn, pressed && styles.pressed]}
              onPress={requestPermission}
            >
              <Text style={styles.primaryBtnText}>Grant Camera Permission</Text>
            </Pressable>
          </View>
        ) : cameraEnabled ? (
          <View style={styles.cameraBox}>
            <CameraView
              style={styles.camera}
              facing="back"
              enableTorch={torchOn}
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              onBarcodeScanned={scanPaused ? undefined : handleBarCodeScanned}
            />
            <ScannerReticle />
            <Text style={styles.scanHint}>
              {loading ? 'Analyzing onchain pools...' : 'Align Solana QR inside brackets'}
            </Text>
            <View style={styles.cameraControls}>
              <Pressable
                style={({ pressed }) => [
                  styles.controlChip,
                  torchOn && styles.controlChipActive,
                  pressed && styles.pressed,
                ]}
                onPress={() => setTorchOn((prev) => !prev)}
              >
                <Text style={[styles.controlText, torchOn && styles.controlTextActive]}>
                  {torchOn ? '✦ Torch ON' : '✦ Torch'}
                </Text>
              </Pressable>
              <View style={styles.rightCamBtns}>
                {scanPaused && (
                  <Pressable
                    style={({ pressed }) => [
                      styles.controlChip,
                      styles.resumeChip,
                      pressed && styles.pressed,
                    ]}
                    onPress={() => setScanPaused(false)}
                  >
                    <Text style={styles.resumeText}>↻ Scan Again</Text>
                  </Pressable>
                )}
                <Pressable
                  style={({ pressed }) => [styles.controlChip, styles.offChip, pressed && styles.pressed]}
                  onPress={handleToggleCamera}
                >
                  <Text style={styles.offText}>Turn Off</Text>
                </Pressable>
              </View>
            </View>
          </View>
        ) : (
          <View style={styles.standbyBox}>
            <View style={styles.standbyIconRing}>
              <Text style={styles.standbyIcon}>⌖</Text>
            </View>
            <Text style={styles.standbyTitle}>Camera Paused · Battery Saver</Text>
            <Text style={styles.standbyBody}>
              Camera hardware is turned off. Turn it back on anytime or inspect via Paste / Quick-Scan below.
            </Text>
            <Pressable
              style={({ pressed }) => [styles.turnOnBtn, pressed && styles.pressed]}
              onPress={handleToggleCamera}
            >
              <Text style={styles.turnOnBtnText}>Turn Camera On</Text>
            </Pressable>
          </View>
        )}
      </View>

      {recentScans.length > 0 && (
        <View style={styles.recentSection}>
          <Text style={styles.sectionLabel}>Recent Scans</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.recentRow}>
            {recentScans.map((item) => {
              const color = verdictColor(item.risk.verdict);
              const bg = verdictBg(item.risk.verdict);
              return (
                <Pressable
                  key={item.metrics.address}
                  style={({ pressed }) => [styles.recentPill, pressed && styles.pressed]}
                  onPress={() => onSelectToken(item)}
                >
                  <Text style={styles.recentSymbol}>{item.metrics.symbol}</Text>
                  <View style={[styles.recentScoreBadge, { backgroundColor: bg, borderColor: color }]}>
                    <Text style={[styles.recentScoreText, { color }]}>{item.risk.score}</Text>
                  </View>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      )}

      <View style={styles.card}>
        <Text style={styles.sectionLabel}>Inspect Address, Solana Pay URI, or URL</Text>
        <View style={styles.inputRow}>
          <View style={styles.inputWrap}>
            <TextInput
              style={styles.input}
              value={manualInput}
              onChangeText={setManualInput}
              placeholder="So11111111... or solana:..."
              placeholderTextColor={COLORS.textMuted}
              autoCapitalize="none"
              autoCorrect={false}
            />
            {manualInput.length > 0 && (
              <Pressable onPress={() => setManualInput('')} style={styles.clearBtn}>
                <Text style={styles.clearText}>×</Text>
              </Pressable>
            )}
          </View>
          <Pressable
            style={({ pressed }) => [styles.secondaryBtn, pressed && styles.pressed]}
            onPress={handlePaste}
          >
            <Text style={styles.secondaryBtnText}>Paste</Text>
          </Pressable>
        </View>
        <Pressable
          style={({ pressed }) => [
            styles.primaryBtn,
            loading && styles.disabledBtn,
            pressed && styles.pressed,
          ]}
          onPress={() => inspectRawInput(manualInput)}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color="#06080D" />
          ) : (
            <Text style={styles.primaryBtnText}>Run CoinGecko Safety Check</Text>
          )}
        </Pressable>

        {error && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}
      </View>

      <View style={styles.card}>
        <View style={styles.samplesHeader}>
          <Text style={styles.sectionLabel}>Quick-Scan Tokens</Text>
          <Text style={styles.samplesHint}>1-Tap Live Audit</Text>
        </View>
        <View style={styles.chipsGrid}>
          {QUICK_SAMPLES.map((sample) => (
            <Pressable
              key={sample.label}
              style={({ pressed }) => [
                styles.sampleCard,
                { borderColor: `${sample.accent}44` },
                pressed && styles.pressed,
              ]}
              onPress={() => {
                setManualInput(sample.address);
                inspectRawInput(sample.address);
              }}
            >
              <View style={[styles.sampleDot, { backgroundColor: sample.accent }]} />
              <View>
                <Text style={styles.sampleChipText}>{sample.label}</Text>
                <Text style={styles.sampleSubText}>{sample.sub}</Text>
              </View>
            </Pressable>
          ))}
        </View>
      </View>

      <CoinGeckoAttribution />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: 16, paddingBottom: 30 },
  pressed: { opacity: 0.78 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  headerTextCol: { flex: 1, paddingRight: 8 },
  eyebrow: {
    color: COLORS.solanaGreen,
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: 1.1,
    marginBottom: 4,
  },
  title: { color: COLORS.text, fontSize: 24, fontWeight: '900', letterSpacing: -0.3 },
  camPowerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  camPowerOn: {
    backgroundColor: COLORS.solanaGreenBg,
    borderColor: COLORS.solanaGreen,
  },
  camPowerOff: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.borderStrong,
  },
  camPowerDot: { width: 7, height: 7, borderRadius: 4 },
  camPowerText: { fontSize: 11.5, fontWeight: '800' },
  subtitle: { color: COLORS.textMuted, fontSize: 13, marginTop: 4, marginBottom: 14, lineHeight: 19 },
  cameraCard: {
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    marginBottom: 14,
  },
  cameraBox: {
    height: 224,
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#04060A',
  },
  camera: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  scanHint: {
    position: 'absolute',
    top: 12,
    backgroundColor: 'rgba(6, 8, 13, 0.78)',
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '700',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    overflow: 'hidden',
  },
  cameraControls: {
    position: 'absolute',
    bottom: 12,
    left: 12,
    right: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  rightCamBtns: { flexDirection: 'row', gap: 6 },
  controlChip: {
    backgroundColor: 'rgba(6, 8, 13, 0.86)',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
  },
  controlChipActive: { borderColor: COLORS.caution, backgroundColor: COLORS.cautionBg },
  controlText: { color: COLORS.text, fontSize: 12, fontWeight: '700' },
  controlTextActive: { color: COLORS.caution },
  resumeChip: { borderColor: COLORS.solanaGreen, backgroundColor: COLORS.solanaGreenBg },
  resumeText: { color: COLORS.solanaGreen, fontSize: 12, fontWeight: '800' },
  offChip: { borderColor: COLORS.danger, backgroundColor: 'rgba(255, 77, 106, 0.16)' },
  offText: { color: COLORS.danger, fontSize: 12, fontWeight: '800' },
  standbyBox: {
    paddingVertical: 26,
    paddingHorizontal: 20,
    alignItems: 'center',
    gap: 8,
  },
  standbyIconRing: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.surfaceAlt,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 2,
  },
  standbyIcon: { color: COLORS.textMuted, fontSize: 20, fontWeight: '800' },
  standbyTitle: { color: COLORS.text, fontSize: 15, fontWeight: '800' },
  standbyBody: {
    color: COLORS.textMuted,
    fontSize: 12.5,
    textAlign: 'center',
    lineHeight: 18,
  },
  turnOnBtn: {
    marginTop: 4,
    backgroundColor: COLORS.solanaGreenBg,
    borderColor: COLORS.solanaGreen,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  turnOnBtnText: { color: COLORS.solanaGreen, fontSize: 13, fontWeight: '800' },
  permissionBox: { padding: 20, alignItems: 'center', gap: 10 },
  permissionBadge: {
    backgroundColor: COLORS.solanaGreenBg,
    borderColor: COLORS.solanaGreen,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
  },
  permissionBadgeText: {
    color: COLORS.solanaGreen,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1,
  },
  permissionTitle: { color: COLORS.text, fontSize: 16, fontWeight: '800', textAlign: 'center' },
  permissionBody: { color: COLORS.textMuted, fontSize: 13, textAlign: 'center', lineHeight: 19 },
  recentSection: { marginBottom: 14, gap: 8 },
  recentRow: { gap: 8, paddingVertical: 2 },
  recentPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: 999,
    paddingLeft: 12,
    paddingRight: 6,
    paddingVertical: 6,
  },
  recentSymbol: { color: COLORS.text, fontSize: 12.5, fontWeight: '800' },
  recentScoreBadge: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  recentScoreText: { fontSize: 11, fontWeight: '900', fontVariant: ['tabular-nums'] },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    padding: 15,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 14,
    gap: 11,
  },
  sectionLabel: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  inputRow: { flexDirection: 'row', gap: 8 },
  inputWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
  },
  input: {
    flex: 1,
    color: COLORS.text,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 13,
    fontFamily: 'monospace',
  },
  clearBtn: { paddingHorizontal: 10, paddingVertical: 8 },
  clearText: { color: COLORS.textMuted, fontSize: 18, fontWeight: '700' },
  secondaryBtn: {
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    paddingHorizontal: 15,
    justifyContent: 'center',
  },
  secondaryBtnText: { color: COLORS.text, fontWeight: '800', fontSize: 13 },
  primaryBtn: {
    backgroundColor: COLORS.solanaGreen,
    borderRadius: 13,
    paddingVertical: 14,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  disabledBtn: { opacity: 0.6 },
  primaryBtnText: { color: '#06080D', fontWeight: '900', fontSize: 14 },
  errorBox: {
    backgroundColor: COLORS.dangerBg,
    borderWidth: 1,
    borderColor: COLORS.danger,
    borderRadius: 10,
    padding: 10,
  },
  errorText: { color: COLORS.danger, fontSize: 12, fontWeight: '700' },
  samplesHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  samplesHint: { color: COLORS.solanaPurple, fontSize: 11, fontWeight: '700' },
  chipsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  sampleCard: {
    width: '48.7%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.surfaceAlt,
    borderWidth: 1,
    borderRadius: 13,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  sampleDot: { width: 10, height: 10, borderRadius: 5 },
  sampleChipText: { color: COLORS.text, fontSize: 14, fontWeight: '800' },
  sampleSubText: { color: COLORS.textMuted, fontSize: 11, fontWeight: '600' },
});
