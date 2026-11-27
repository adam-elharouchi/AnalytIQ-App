/**
 * The signature element (D-056): a frosted "IDE window" with three
 * traffic-light dots and a mono title. On the website it decorated the
 * hero; here it frames the student's own material — a card titled with its
 * source page, a solve result, the sign-in form.
 */
import { BlurView } from 'expo-blur';
import type { ReactNode } from 'react';
import { Platform, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { color, elevation, font, radius, space } from '@/theme/tokens';

type Props = {
  title: string;
  children: ReactNode;
  /** Replaces the three dots, e.g. the round IQ badge on the Ask window. */
  badge?: ReactNode;
  /** A window holding a form trades some glass for legibility. */
  solid?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

export function Window({ title, children, badge, solid, style, testID }: Props) {
  // Android blur needs a BlurTargetView wrapping whatever sits behind, which
  // a floating window cannot know about. A near-opaque fill reads the same
  // on navy, so Android gets that instead of a half-working blur.
  const useBlur = Platform.OS === 'ios' && !solid;
  return (
    <View
      testID={testID}
      style={[
        styles.frame,
        { backgroundColor: useBlur ? color.windowGlass : color.windowSolid },
        style,
      ]}>
      {useBlur ? <BlurView intensity={30} tint="dark" style={StyleSheet.absoluteFill} /> : null}
      <View style={styles.bar}>
        {badge ?? (
          <>
            <View style={[styles.dot, { backgroundColor: color.dotRed }]} />
            <View style={[styles.dot, { backgroundColor: color.dotYellow }]} />
            <View style={[styles.dot, { backgroundColor: color.dotGreen }]} />
          </>
        )}
        <Text style={styles.title} numberOfLines={1}>
          {title}
        </Text>
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: color.borderStrong,
    overflow: 'hidden',
    ...elevation.window,
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: space[2],
    paddingHorizontal: space[3],
    backgroundColor: color.windowBar,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(226,232,240,0.12)',
  },
  dot: { width: 9, height: 9, borderRadius: 5 },
  title: {
    flex: 1,
    marginLeft: space[2],
    textAlign: 'right',
    fontFamily: font.mono,
    fontSize: 11,
    color: 'rgba(255,255,255,0.55)',
  },
});
