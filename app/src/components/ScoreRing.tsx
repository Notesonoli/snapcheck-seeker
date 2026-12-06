import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import type { RiskVerdict } from '../lib/riskEngine';
import { COLORS, verdictBg, verdictColor, verdictLabel } from '../theme';

interface Props {
  score: number;
  verdict: RiskVerdict;
}

export function ScoreRing({ score, verdict }: Props) {
  const fillAnim = useRef(new Animated.Value(0)).current;
  const accent = verdictColor(verdict);
  const bgTint = verdictBg(verdict);

  useEffect(() => {
    fillAnim.setValue(0);
    Animated.timing(fillAnim, {
      toValue: Math.max(0, Math.min(100, score)),
      duration: 650,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [score, fillAnim]);

  const width = fillAnim.interpolate({
    inputRange: [0, 100],
    outputRange: ['0%', '100%'],
  });

  return (
    <View style={styles.wrapper}>
      <View style={styles.topRow}>
        <View style={[styles.outerRing, { borderColor: bgTint, backgroundColor: bgTint }]}>
          <View style={[styles.innerRing, { borderColor: accent }]}>
            <Text style={[styles.scoreNum, { color: accent }]}>{score}</Text>
            <Text style={styles.scoreMax}>/100</Text>
          </View>
        </View>

        <View style={styles.meterCol}>
          <View style={styles.labelRow}>
            <Text style={styles.meterLabel}>Onchain Health Score</Text>
            <View style={[styles.verdictChip, { backgroundColor: bgTint, borderColor: accent }]}>
              <Text style={[styles.verdictText, { color: accent }]}>{verdictLabel(verdict)}</Text>
            </View>
          </View>
          <View style={styles.track}>
            <Animated.View style={[styles.fill, { width, backgroundColor: accent }]} />
          </View>
          <Text style={styles.scaleHint}>0 High Risk · 45 Caution · 70+ Low Risk</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    marginTop: 14,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  outerRing: {
    width: 82,
    height: 82,
    borderRadius: 41,
    borderWidth: 2,
    justifyContent: 'center',
    alignItems: 'center',
  },
  innerRing: {
    width: 68,
    height: 68,
    borderRadius: 34,
    borderWidth: 2.5,
    backgroundColor: COLORS.bg,
    justifyContent: 'center',
    alignItems: 'center',
  },
  scoreNum: {
    fontSize: 22,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
    lineHeight: 25,
  },
  scoreMax: {
    color: COLORS.textMuted,
    fontSize: 10,
    fontWeight: '700',
  },
  meterCol: {
    flex: 1,
    gap: 8,
  },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 6,
  },
  meterLabel: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  verdictChip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  verdictText: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  track: {
    height: 8,
    borderRadius: 999,
    backgroundColor: COLORS.surfaceAlt,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: 999,
  },
  scaleHint: {
    color: COLORS.textMuted,
    fontSize: 10,
    fontWeight: '600',
  },
});
