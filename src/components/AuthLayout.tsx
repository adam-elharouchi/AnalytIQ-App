import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { color, size, space } from '@/theme/tokens';

import { FloatingWindows } from './FloatingWindows';
import { Screen } from './Screen';
import { Window } from './Window';
import { Wordmark } from './Wordmark';

/**
 * The sign-in family of screens (mockup screen 1, D-056): the wordmark
 * centred, the form inside a window that holds still, and the website's
 * windows drifting behind it.
 */
export function AuthLayout({
  windowTitle,
  tagline = 'Study what you were actually taught.',
  children,
  footer,
}: {
  windowTitle: string;
  tagline?: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <Screen centered background={<FloatingWindows />}>
      <View style={styles.head}>
        <Wordmark />
        <Text style={styles.tagline}>{tagline}</Text>
      </View>
      <Window title={windowTitle} solid>
        <View style={styles.body}>{children}</View>
      </Window>
      {footer ? <View style={styles.footer}>{footer}</View> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { alignItems: 'center', marginBottom: space[6] },
  tagline: { marginTop: space[2], color: color.text2, fontSize: size.base, textAlign: 'center' },
  body: { padding: space[5], paddingBottom: space[4] },
  footer: { marginTop: space[5], alignItems: 'center' },
});
