import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useBottomTabBarHeight } from 'expo-router/js-tabs';

import { color, size, space } from '@/theme/tokens';

import { Window } from './Window';

/**
 * A tab whose real screen arrives in a later build (N3/N4). Says so
 * plainly instead of showing an empty page that looks broken.
 */
export function ComingSoon({ title, heading, body }: { title: string; heading: string; body: string }) {
  const tabBar = useBottomTabBarHeight();
  return (
    <ScrollView style={styles.page} contentContainerStyle={[styles.content, { paddingBottom: tabBar + space[5] }]}>
      <Window title={title}>
        <View style={styles.body}>
          <Text style={styles.heading}>{heading}</Text>
          <Text style={styles.text}>{body}</Text>
        </View>
      </Window>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: color.bg },
  content: { padding: space[5] },
  body: { padding: space[5], gap: space[2] },
  heading: { color: color.text, fontSize: size.lg, fontWeight: '700' },
  text: { color: color.text2, fontSize: size.base, lineHeight: 23 },
});
