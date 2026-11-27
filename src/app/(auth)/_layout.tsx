import { Stack } from 'expo-router';

import { color } from '@/theme/tokens';

// The screen at the bottom of this group's stack, so Back from sign-up or
// forgot-password lands on sign-in. Expo Router 58 calls this `anchor`
// (it was initialRouteName, which now logs a warning).
export const unstable_settings = { anchor: 'sign-in' };

export default function AuthLayout() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.bg } }} />;
}
