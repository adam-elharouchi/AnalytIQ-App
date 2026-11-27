import { StyleSheet, Text } from 'react-native';

import { color, size, weight } from '@/theme/tokens';

/** "Analyt" in text colour, "IQ" in the text-safe brand blue. */
export function Wordmark({ fontSize = size.display }: { fontSize?: number }) {
  return (
    <Text style={[styles.mark, { fontSize }]} accessibilityRole="header" accessibilityLabel="AnalytIQ">
      Analyt<Text style={styles.iq}>IQ</Text>
    </Text>
  );
}

const styles = StyleSheet.create({
  mark: { color: color.text, fontWeight: weight.heavy, letterSpacing: -0.8 },
  iq: { color: color.brandText },
});
