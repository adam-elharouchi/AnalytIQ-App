import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { api } from '@/api';
import { clearAfterReinstall } from '@/auth/reinstall';
import { SessionProvider, useSession } from '@/auth/session';
import { secureTokenStore } from '@/auth/tokenStore';
import { UpdateRequiredScreen } from '@/components/UpdateRequiredScreen';
import { useForegroundSync } from '@/sync/useForegroundSync';
import { color } from '@/theme/tokens';

SplashScreen.preventAutoHideAsync().catch(() => undefined);

// Navy everywhere, so no white flashes between screens.
const theme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    primary: color.brandText,
    background: color.bg,
    card: color.surface,
    text: color.text,
    border: color.border,
  },
};

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: color.bg }}>
      <SafeAreaProvider>
        <ThemeProvider value={theme}>
          <SessionProvider client={api} store={secureTokenStore} beforeRestore={clearAfterReinstall}>
            <StatusBar style="light" />
            <RootNavigator />
          </SessionProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function RootNavigator() {
  const { status, updateRequired } = useSession();

  useEffect(() => {
    if (status !== 'loading') SplashScreen.hideAsync().catch(() => undefined);
  }, [status]);

  useForegroundSync(status === 'signedIn' && !updateRequired);

  // The splash screen stays up while the Keychain is read.
  if (status === 'loading') return null;
  if (updateRequired) return <UpdateRequiredScreen storeUrl={updateRequired.storeUrl} />;

  const signedIn = status === 'signedIn';
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.bg } }}>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="review" options={{ gestureEnabled: false, animation: 'slide_from_bottom' }} />
        <Stack.Screen name="camera" options={{ presentation: 'fullScreenModal', animation: 'fade' }} />
        <Stack.Screen
          name="check/[sourceId]"
          options={{
            headerShown: true,
            title: 'Your scan',
            headerBackTitle: 'Back',
            headerStyle: { backgroundColor: color.bg },
            headerTintColor: color.text,
            headerShadowVisible: false,
          }}
        />
        <Stack.Screen
          name="deck/[sourceId]"
          options={{
            headerShown: true,
            title: 'Deck',
            headerBackTitle: 'Back',
            headerStyle: { backgroundColor: color.bg },
            headerTintColor: color.text,
            headerShadowVisible: false,
          }}
        />
        <Stack.Screen
          name="practice/[sourceId]"
          options={{
            headerShown: true,
            title: 'Practice',
            headerBackTitle: 'Deck',
            headerStyle: { backgroundColor: color.bg },
            headerTintColor: color.text,
            headerShadowVisible: false,
          }}
        />
        <Stack.Screen
          name="problem/[sourceId]"
          options={{
            headerShown: true,
            title: 'Solution',
            headerBackTitle: 'Back',
            headerStyle: { backgroundColor: color.bg },
            headerTintColor: color.text,
            headerShadowVisible: false,
          }}
        />
        <Stack.Screen
          name="page/[id]"
          options={{
            presentation: 'modal',
            headerShown: true,
            headerStyle: { backgroundColor: color.surface },
            headerTintColor: color.text,
          }}
        />
        <Stack.Screen
          name="delete-account"
          options={{
            presentation: 'modal',
            headerShown: true,
            title: 'Delete account',
            headerStyle: { backgroundColor: color.surface },
            headerTintColor: color.text,
          }}
        />
        <Stack.Screen
          name="settings"
          options={{
            presentation: 'modal',
            headerShown: true,
            title: 'Settings',
            headerStyle: { backgroundColor: color.surface },
            headerTintColor: color.text,
          }}
        />
      </Stack.Protected>
      {/* Reachable signed in or out: they arrive from a tapped email link. */}
      <Stack.Screen name="signin-link" />
      <Stack.Screen name="reset-password" />
    </Stack>
  );
}
