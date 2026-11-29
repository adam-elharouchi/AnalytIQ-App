import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';

import { color, radius, size, touch, weight } from '@/theme/tokens';

type Props = {
  label: string;
  onPress: () => void;
  /** 'danger' is for the one irreversible action: an outline in the danger colour. */
  variant?: 'primary' | 'secondary' | 'danger';
  disabled?: boolean;
  loading?: boolean;
  testID?: string;
};

/** One primary button per screen; the secondary is an outline; danger marks what cannot be undone. */
export function Button({ label, onPress, variant = 'primary', disabled, loading, testID }: Props) {
  const primary = variant === 'primary';
  const danger = variant === 'danger';
  const inert = disabled || loading;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!inert, busy: !!loading }}
      disabled={inert}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        primary ? styles.primary : danger ? styles.danger : styles.secondary,
        pressed && (primary ? styles.primaryPressed : styles.secondaryPressed),
        inert && styles.inert,
      ]}>
      {loading ? (
        <ActivityIndicator color={primary ? color.white : danger ? color.danger : color.text} />
      ) : (
        <Text style={[styles.label, { color: primary ? color.white : danger ? color.danger : color.text }]}>{label}</Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    height: touch.button,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'transparent',
  },
  primary: { backgroundColor: color.brand },
  primaryPressed: { backgroundColor: color.brandPressed },
  secondary: { borderColor: color.borderStrong, backgroundColor: 'transparent' },
  danger: { borderColor: color.danger, backgroundColor: 'transparent' },
  secondaryPressed: { backgroundColor: color.surface },
  inert: { opacity: 0.5 },
  label: { fontSize: size.base, fontWeight: weight.semibold },
});
