import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { color, space } from '@/theme/tokens';

/**
 * A full screen on the navy page: safe areas respected, content scrolls,
 * and the keyboard pushes forms up rather than covering them.
 */
export function Screen({
  children,
  background,
  centered,
}: {
  children: ReactNode;
  /** Drawn behind everything, unscrolled — the floating windows. */
  background?: ReactNode;
  centered?: boolean;
}) {
  return (
    <View style={styles.page}>
      {background}
      <SafeAreaView style={styles.flex} edges={['top', 'bottom']}>
        <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView
            contentContainerStyle={[styles.content, centered && styles.centered]}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="interactive">
            {children}
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: color.bg },
  flex: { flex: 1 },
  content: { flexGrow: 1, padding: space[5] },
  centered: { justifyContent: 'center' },
});
