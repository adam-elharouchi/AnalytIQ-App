import { BlurView } from 'expo-blur';
import { router } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { Camera, House, Layers, ListChecks, Settings } from 'lucide-react-native';
import { Platform, Pressable, StyleSheet } from 'react-native';

import { color, size, touch, weight } from '@/theme/tokens';

const ICON = { size: 24, strokeWidth: 1.8 } as const;

/**
 * Home · Scan · Solve · Decks, as in the PWA. Settings lives in the header
 * rather than as a fifth tab: four is the comfortable limit on a phone.
 */
export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: color.bg, shadowColor: 'transparent', elevation: 0 },
        headerTintColor: color.text,
        headerTitleAlign: 'left',
        headerTitleStyle: { fontSize: size['2xl'], fontWeight: weight.heavy },
        headerRight: () => (
          <Pressable
            onPress={() => router.push('/settings')}
            accessibilityRole="button"
            accessibilityLabel="Settings"
            hitSlop={6}
            style={styles.gear}
            testID="open-settings">
            <Settings color={color.text2} size={20} strokeWidth={ICON.strokeWidth} />
          </Pressable>
        ),
        tabBarActiveTintColor: color.brandText,
        tabBarInactiveTintColor: color.text2,
        tabBarLabelStyle: { fontSize: 11 },
        tabBarStyle: {
          position: 'absolute',
          borderTopColor: color.border,
          backgroundColor: Platform.OS === 'ios' ? 'transparent' : color.surface,
        },
        tabBarBackground: () =>
          Platform.OS === 'ios' ? (
            <BlurView intensity={40} tint="dark" style={[StyleSheet.absoluteFill, styles.barTint]} />
          ) : null,
        sceneStyle: { backgroundColor: color.bg },
      }}>
      <Tabs.Screen
        name="index"
        options={{ title: 'Today', tabBarLabel: 'Home', tabBarIcon: ({ color: c }) => <House color={c} {...ICON} /> }}
      />
      <Tabs.Screen
        name="scan"
        options={{ title: 'Scan', tabBarIcon: ({ color: c }) => <Camera color={c} {...ICON} /> }}
      />
      <Tabs.Screen
        name="solve"
        options={{ title: 'Solve', tabBarIcon: ({ color: c }) => <ListChecks color={c} {...ICON} /> }}
      />
      <Tabs.Screen
        name="decks"
        options={{ title: 'Decks', tabBarIcon: ({ color: c }) => <Layers color={c} {...ICON} /> }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  gear: {
    width: touch.min,
    height: touch.min,
    marginRight: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  barTint: { backgroundColor: 'rgba(26,34,53,0.6)' },
});
