import { StyleSheet, Text, View } from 'react-native';

import { color, radius, size, space } from '@/theme/tokens';

/** An inline message. The words carry the meaning; colour only supports it. */
export function Notice({ tone, children }: { tone: 'error' | 'info' | 'success'; children: string }) {
  const accent = tone === 'error' ? color.danger : tone === 'success' ? color.success : color.brandText;
  return (
    <View
      style={[styles.box, { borderLeftColor: accent }]}
      accessibilityRole={tone === 'error' ? 'alert' : 'text'}
      accessibilityLiveRegion="polite">
      <Text style={styles.text}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    backgroundColor: color.surface,
    borderRadius: radius.sm,
    borderLeftWidth: 3,
    paddingVertical: space[3],
    paddingHorizontal: space[3],
    marginBottom: space[4],
  },
  text: { color: color.text, fontSize: size.sm, lineHeight: 20 },
});
