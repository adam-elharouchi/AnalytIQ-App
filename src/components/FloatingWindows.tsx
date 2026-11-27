/**
 * The welcome screen's background: the website hero's drifting IDE windows,
 * rewritten with a student's material instead of pandas code (D-056).
 *
 * Decorative only — hidden from screen readers, never tappable — and still
 * when the OS asks for reduced motion.
 */
import { useEffect, type ReactNode } from 'react';
import { StyleSheet, Text, View, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { color, font, motion } from '@/theme/tokens';

import { Window } from './Window';

function Drift({
  children,
  style,
  durationMs,
  delayMs,
}: {
  children: ReactNode;
  style: ViewStyle;
  durationMs: number;
  delayMs: number;
}) {
  const reduce = useReducedMotion();
  const t = useSharedValue(0);

  useEffect(() => {
    if (reduce) return;
    const half = durationMs / 2;
    const ease = Easing.inOut(Easing.sin);
    t.value = withDelay(
      delayMs,
      withRepeat(
        withSequence(withTiming(1, { duration: half, easing: ease }), withTiming(0, { duration: half, easing: ease })),
        -1,
      ),
    );
  }, [reduce, durationMs, delayMs, t]);

  const animated = useAnimatedStyle(() => ({
    transform: [
      { translateY: -motion.float.amplitude * t.value },
      { rotate: `${0.3 * t.value - 0.1}deg` },
    ],
  }));

  return <Animated.View style={[styles.abs, style, animated]}>{children}</Animated.View>;
}

function Cursor() {
  const reduce = useReducedMotion();
  const o = useSharedValue(1);
  useEffect(() => {
    if (reduce) return;
    o.value = withRepeat(withSequence(withTiming(0, { duration: 500 }), withTiming(1, { duration: 500 })), -1);
  }, [reduce, o]);
  const animated = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.Text style={[styles.code, { color: color.brandText }, animated]}>▍</Animated.Text>;
}

const C = ({ children, tint }: { children: ReactNode; tint?: string }) => (
  <Text style={[styles.code, tint ? { color: tint } : null]}>{children}</Text>
);

export function FloatingWindows() {
  const [a, b, c] = motion.float.durationsMs;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Drift style={{ top: 64, left: -40, width: 210, opacity: 0.75 }} durationMs={a} delayMs={0}>
        <Window title="lecture_04.pdf · p.12">
          <View style={styles.body}>
            <C tint={color.codeComment}># Derivative of a product</C>
            <C>d/dx[f·g] = f′g + fg′</C>
          </View>
        </Window>
      </Drift>
      <Drift style={{ top: 92, right: -46, width: 196, opacity: 0.75 }} durationMs={b} delayMs={1200}>
        <Window title="solve.py">
          <View style={styles.body}>
            <Text style={styles.code}>
              <Text style={{ color: color.codeKeyword }}>solve</Text>(x**2 - 5*x + 6)
            </Text>
            <Text style={styles.code}>
              → x = <Text style={{ color: color.codeNumber }}>2</Text>,{' '}
              <Text style={{ color: color.codeNumber }}>3</Text>{' '}
              <Text style={{ color: color.codeString }}>✓</Text>
            </Text>
          </View>
        </Window>
      </Drift>
      <Drift style={{ bottom: 40, right: -30, width: 190, opacity: 0.5 }} durationMs={c} delayMs={2400}>
        <Window title="card 7 of 24">
          <View style={[styles.body, styles.row]}>
            <C>What does the chain rule say?</C>
            <Cursor />
          </View>
        </Window>
      </Drift>
      {/* The website's readability veil, centred where the form sits. */}
      <View style={styles.veil} />
    </View>
  );
}

const styles = StyleSheet.create({
  abs: { position: 'absolute' },
  body: { paddingVertical: 10, paddingHorizontal: 12 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end' },
  code: { fontFamily: font.mono, fontSize: 11, lineHeight: 18, color: '#e6ebf5' },
  veil: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(17,24,39,0.55)' },
});
