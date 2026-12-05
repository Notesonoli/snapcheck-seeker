import React from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { COLORS } from '../theme';

export function CoinGeckoAttribution() {
  return (
    <Pressable
      onPress={() => Linking.openURL('https://www.coingecko.com/en/api')}
      style={styles.container}
      accessibilityRole="link"
    >
      <View style={styles.dot} />
      <Text style={styles.text}>Onchain market data powered by CoinGecko</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginTop: 12,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.solanaGreen,
  },
  text: {
    color: COLORS.textMuted,
    fontSize: 12,
    fontWeight: '600',
  },
});
