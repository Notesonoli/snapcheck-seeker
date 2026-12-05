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
import { fetchAnalyzedToken, type AnalyzedToken } from '../lib/coingeckoClient';
import { parseSolanaInput } from '../lib/solanaParser';
import { COLORS } from '../theme';

interface Props {
  onSelectToken: (token: AnalyzedToken, solanaPayNote?: string) => void;
}

const QUICK_SAMPLES = [
  { label: 'SOL', address: 'So11111111111111111111111111111111111111112' },
  { label: 'USDC', address: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v' },
  { label: 'JUP', address: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN' },
  { label: 'BONK', address: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263' },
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
        <Text style={styles.title}>QR Safety Radar</Text>
        <Text style={styles.subtitle}>
          Scan any Solana Pay QR or token mint to check live CoinGecko liquidity & rug risk.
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
            <View pointerEvents="none" style={styles.reticle} />
            <View style={styles.cameraControls}>
              <Pressable
                style={styles.controlChip}
                onPress={() => setTorchOn((prev) => !prev)}
              >
                <Text style={styles.controlText}>{torchOn ? 'Torch ON' : 'Torch OFF'}</Text>
              </Pressable>
              {scanPaused && (
                <Pressable
                  style={[styles.controlChip, styles.resumeChip]}
                  onPress={() => setScanPaused(false)}
                >
                  <Text style={styles.resumeText}>Scan Again</Text>
                </Pressable>
              )}
            </View>
          </View>
        ) : (
          <View style={styles.permissionBox}>
            <Text style={styles.permissionTitle}>Camera Access Required for QR Scanning</Text>
            <Text style={styles.permissionBody}>
              Grant camera permission to scan Solana Pay QR codes, or use Quick-Scan / Paste below.
            </Text>
            <Pressable style={styles.primaryBtn} onPress={requestPermission}>
              <Text style={styles.primaryBtnText}>Enable Camera</Text>
            </Pressable>
          </View>
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionLabel}>Paste Address, Solana Pay URI, or Solscan URL</Text>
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
          <Pressable style={styles.secondaryBtn} onPress={handlePaste}>
            <Text style={styles.secondaryBtnText}>Paste</Text>
          </Pressable>
        </View>
        <Pressable
          style={[styles.primaryBtn, loading && styles.disabledBtn]}
          onPress={() => inspectRawInput(manualInput)}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color="#0B0E14" />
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
        <Text style={styles.sectionLabel}>Quick-Scan Samples (Instant Demo)</Text>
        <View style={styles.chipsRow}>
          {QUICK_SAMPLES.map((sample) => (
            <Pressable
              key={sample.label}
              style={styles.sampleChip}
              onPress={() => {
                setManualInput(sample.address);
                inspectRawInput(sample.address);
              }}
            >
              <Text style={styles.sampleChipText}>{sample.label}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      <CoinGeckoAttribution />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    padding: 16,
    paddingBottom: 28,
  },
  header: {
    marginBottom: 14,
  },
  title: {
    color: COLORS.text,
    fontSize: 22,
    fontWeight: '800',
  },
  subtitle: {
    color: COLORS.textMuted,
    fontSize: 13,
    marginTop: 4,
    lineHeight: 18,
  },
  cameraCard: {
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 14,
  },
  cameraBox: {
    height: 240,
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center',
  },
  camera: {
    ...StyleSheet.absoluteFillObject,
  },
  reticle: {
    width: 156,
    height: 156,
    borderRadius: 18,
    borderWidth: 2,
    borderColor: COLORS.solanaGreen,
    backgroundColor: 'rgba(20, 241, 149, 0.05)',
  },
  cameraControls: {
    position: 'absolute',
    bottom: 10,
    left: 10,
    right: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  controlChip: {
    backgroundColor: 'rgba(11, 14, 20, 0.82)',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  controlText: {
    color: COLORS.text,
    fontSize: 12,
    fontWeight: '700',
  },
  resumeChip: {
    borderColor: COLORS.solanaGreen,
  },
  resumeText: {
    color: COLORS.solanaGreen,
    fontSize: 12,
    fontWeight: '700',
  },
  permissionBox: {
    padding: 18,
    alignItems: 'center',
    gap: 10,
  },
  permissionTitle: {
    color: COLORS.text,
    fontSize: 15,
    fontWeight: '700',
    textAlign: 'center',
  },
  permissionBody: {
    color: COLORS.textMuted,
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 18,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 14,
    gap: 10,
  },
  sectionLabel: {
    color: COLORS.textMuted,
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  inputRow: {
    flexDirection: 'row',
    gap: 8,
  },
  input: {
    flex: 1,
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    color: COLORS.text,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
  },
  secondaryBtn: {
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 14,
    justifyContent: 'center',
  },
  secondaryBtnText: {
    color: COLORS.text,
    fontWeight: '700',
    fontSize: 13,
  },
  primaryBtn: {
    backgroundColor: COLORS.solanaGreen,
    borderRadius: 12,
    paddingVertical: 13,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  disabledBtn: {
    opacity: 0.6,
  },
  primaryBtnText: {
    color: '#0B0E14',
    fontWeight: '800',
    fontSize: 14,
  },
  errorBox: {
    backgroundColor: 'rgba(255, 77, 106, 0.12)',
    borderWidth: 1,
    borderColor: COLORS.danger,
    borderRadius: 10,
    padding: 10,
  },
  errorText: {
    color: COLORS.danger,
    fontSize: 12,
    fontWeight: '600',
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  sampleChip: {
    backgroundColor: COLORS.surfaceAlt,
    borderColor: COLORS.solanaPurple,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  sampleChipText: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: '700',
  },
});
