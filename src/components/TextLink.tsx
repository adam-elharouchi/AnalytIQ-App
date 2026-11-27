import { Pressable, StyleSheet, Text } from 'react-native';

import { color, size, touch, weight } from '@/theme/tokens';

/** A text-only action, still a full 44pt tap target. */
export function TextLink({
  label,
  onPress,
  prefix,
  testID,
}: {
  label: string;
  onPress: () => void;
  prefix?: string;
  testID?: string;
}) {
  return (
    <Pressable testID={testID} onPress={onPress} accessibilityRole="link" hitSlop={8} style={styles.hit}>
      <Text style={styles.text}>
        {prefix ? <Text style={styles.prefix}>{prefix} </Text> : null}
        <Text style={styles.link}>{label}</Text>
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hit: { minHeight: touch.min, justifyContent: 'center', alignSelf: 'center' },
  text: { fontSize: size.sm, textAlign: 'center' },
  prefix: { color: color.text2 },
  link: { color: color.brandText, fontWeight: weight.semibold },
});
