import { useState } from 'react';
import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';

import { color, radius, size, space, touch } from '@/theme/tokens';

type Props = Omit<TextInputProps, 'style'> & {
  /** Always visible: a placeholder is not a label. */
  label: string;
  error?: string | null;
};

export function TextField({ label, error, onFocus, onBlur, ...input }: Props) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={color.text2}
        selectionColor={color.brandText}
        keyboardAppearance="dark"
        {...input}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        style={[styles.input, focused && styles.focused, !!error && styles.invalid]}
      />
      {error ? (
        <Text style={styles.error} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginBottom: space[4] },
  label: { fontSize: 13, color: color.text2, marginBottom: 6 },
  input: {
    height: touch.field,
    borderRadius: radius.md,
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.border,
    paddingHorizontal: 14,
    fontSize: size.base,
    color: color.text,
  },
  focused: {
    borderColor: color.brand,
    // The 3pt ring from the mockup; a shadow is the closest native match.
    shadowColor: color.brand,
    shadowOpacity: 0.35,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 0 },
  },
  invalid: { borderColor: color.danger },
  error: { marginTop: 6, fontSize: 13, color: color.danger },
});
