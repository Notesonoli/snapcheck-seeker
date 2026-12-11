import React from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { COLORS } from '../theme';

export const CoinGeckoAttribution = React.memo(function CoinGeckoAttribution() {
  return (
    <Pressable
      onPress={() => Linking.openURL('https://www.coingecko.com/en/api')}
      style={({ pressed }) => [styles.container, pressed && styles.pressed]}
      accessibilityRole="link"
    >
      <View style={styles.left}>
        <View style={styles.dot} />
        <Text style={styles.text}>Onchain market data powered by CoinGecko</Text>
      </View>
      <Text style={styles.arrow}>↗</Text>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginTop: 14,
  },
  pressed: {
    opacity: 0.78,
  },
  left: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: COLORS.solanaGreen,
  },
  text: {
    color: COLORS.textMuted,
    fontSize: 11.5,
    fontWeight: '600',
  },
  arrow: {
    color: COLORS.solanaGreen,
    fontSize: 13,
    fontWeight: '800',
  },
});
