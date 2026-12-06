import React, { useState } from 'react';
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
import { COLORS } from '../theme';

interface Props {
  onSelectToken: (token: AnalyzedToken, solanaPayNote?: string) => void;
}

const QUICK_SAMPLES = [
  { label: 'SOL', sub: 'Native', accent: '#14F195', address: 'So11111111111111111111111111111111111111112' },
  { label: 'USDC', sub: 'Stable', accent: '#38BDF8', address: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v' },
  { label: 'JUP', sub: 'DEX', accent: '#9945FF', address: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN' },
  { label: 'BONK', sub: 'Meme', accent: '#FFB020', address: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263' },
];

export function ScannerScreen({ onSelectToken }: Props) {
  const [permission, requestPermission] = useCameraPermissions();
  const [torchOn, setTorchOn] = useState(false);
  const [scanPaused, setScanPaused] = useState(false);
  const [manualInput, setManualInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function inspectRawInput(raw: string) {
    if (loading) return;
    setError(null);

    const parsed = parseSolanaInput(raw);
    if (parsed.kind === 'invalid') {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setError(parsed.reason);
      return;
    }

    setLoading(true);
    try {
      const analyzed = await fetchAnalyzedToken(parsed.lookupAddress);
      if (analyzed.risk.verdict === 'SAFE') {
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } else if (analyzed.risk.verdict === 'CAUTION') {
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      } else {
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      }

      const payNote =
        parsed.kind === 'solana_pay'
          ? `Solana Pay QR (${parsed.label || 'Transfer'}${parsed.amount ? ` · ${parsed.amount}` : ''})`
          : undefined;
      onSelectToken(analyzed, payNote);
    } catch (err) {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setError(err instanceof Error ? err.message : 'Failed to fetch token data.');
    } finally {
      setLoading(false);
    }
  }

  async function handleBarCodeScanned(result: BarcodeScanningResult) {
    if (scanPaused || loading) return;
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
    await inspectRawInput(text.trim());
  }

  return (
    <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
      <View style={styles.header}>
        <Text style={styles.eyebrow}>REAL-TIME TOKEN SAFETY</Text>
        <Text style={styles.title}>QR Safety Radar</Text>
        <Text style={styles.subtitle}>
          Scan a Solana Pay QR, token mint, or explorer URL for instant CoinGecko liquidity & rug diagnostics.
        </Text>
      </View>

      <View style={styles.cameraCard}>
        {permission?.granted ? (
          <View style={styles.cameraBox}>
            <CameraView
              style={styles.camera}
              facing="back"
              enableTorch={torchOn}
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              onBarcodeScanned={scanPaused ? undefined : handleBarCodeScanned}
            />
            <ScannerReticle />
            <Text pointerEvents="none" style={styles.scanHint}>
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
              {scanPaused && (
                <Pressable
                  style={({ pressed }) => [styles.controlChip, styles.resumeChip, pressed && styles.pressed]}
                  onPress={() => setScanPaused(false)}
                >
                  <Text style={styles.resumeText}>↻ Scan Again</Text>
                </Pressable>
              )}
            </View>
          </View>
        ) : (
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
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionLabel}>Inspect Address, Solana Pay URI, or URL</Text>
        <View style={styles.inputRow}>
          <TextInput
            style={styles.input}
            value={manualInput}
            onChangeText={setManualInput}
            placeholder="So11111111... or solana:..."
            placeholderTextColor={COLORS.textMuted}
            autoCapitalize="none"
            autoCorrect={false}
          />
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
  header: { marginBottom: 14 },
  eyebrow: {
    color: COLORS.solanaGreen,
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: 1.1,
    marginBottom: 4,
  },
  title: { color: COLORS.text, fontSize: 24, fontWeight: '900', letterSpacing: -0.3 },
  subtitle: { color: COLORS.textMuted, fontSize: 13, marginTop: 4, lineHeight: 19 },
  cameraCard: {
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    marginBottom: 14,
  },
  cameraBox: {
    height: 264,
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#04060A',
  },
  camera: { ...StyleSheet.absoluteFillObject },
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
  },
  controlChip: {
    backgroundColor: 'rgba(6, 8, 13, 0.84)',
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
  },
  controlChipActive: {
    borderColor: COLORS.caution,
    backgroundColor: COLORS.cautionBg,
  },
  controlText: { color: COLORS.text, fontSize: 12, fontWeight: '700' },
  controlTextActive: { color: COLORS.caution },
  resumeChip: { borderColor: COLORS.solanaGreen, backgroundColor: COLORS.solanaGreenBg },
  resumeText: { color: COLORS.solanaGreen, fontSize: 12, fontWeight: '800' },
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
  input: {
    flex: 1,
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    color: COLORS.text,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 13,
    fontFamily: 'monospace',
  },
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
