import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { COLORS } from '../theme';

interface Props {
  count?: number;
}

export function SkeletonLoader({ count = 4 }: Props) {
  const pulse = useRef(new Animated.Value(0.45)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 0.9,
          duration: 750,
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0.45,
          duration: 750,
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  return (
    <View style={styles.stack}>
      {Array.from({ length: count }).map((_, idx) => (
        <Animated.View key={idx} style={[styles.card, { opacity: pulse }]}>
          <View style={styles.row}>
            <View style={styles.avatar} />
            <View style={styles.lines}>
              <View style={styles.lineLg} />
              <View style={styles.lineSm} />
            </View>
            <View style={styles.pill} />
          </View>
          <View style={styles.bar} />
        </Animated.View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 10 },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    gap: 12,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.surfaceAlt,
  },
  lines: { flex: 1, gap: 6 },
  lineLg: {
    width: '62%',
    height: 12,
    borderRadius: 6,
    backgroundColor: COLORS.surfaceAlt,
  },
  lineSm: {
    width: '40%',
    height: 10,
    borderRadius: 5,
    backgroundColor: COLORS.surfaceAlt,
  },
  pill: {
    width: 72,
    height: 24,
    borderRadius: 999,
    backgroundColor: COLORS.surfaceAlt,
  },
  bar: {
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.surfaceAlt,
  },
});
