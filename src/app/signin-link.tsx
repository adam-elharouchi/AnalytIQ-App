/**
 * Where a tapped magic link lands: https://myanalytiq.com/signin-link?token=…
 * Once Apple and Google know the app (APPLE_TEAM_ID / the Android
 * fingerprint on the server, D-053), that URL opens here instead of Safari.
 */
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { useSession } from '@/auth/session';
import { AuthLayout } from '@/components/AuthLayout';
import { Button } from '@/components/Button';
import { Notice } from '@/components/Notice';
import { messageFor } from '@/lib/errors';
import { color, size, space } from '@/theme/tokens';

export default function SignInLink() {
  const { token } = useLocalSearchParams<{ token?: string }>();
  const { consumeMagicLink, status } = useSession();
  const [error, setError] = useState<string | null>(
    token ? null : 'That sign-in link is incomplete. Request a new one from the sign-in screen.',
  );
  // A link is single-use: a second render must not spend it again.
  const tried = useRef(false);

  useEffect(() => {
    if (tried.current || !token) return;
    tried.current = true;
    consumeMagicLink(String(token))
      .then(() => router.replace('/'))
      .catch((e) => setError(messageFor(e)));
  }, [token, consumeMagicLink]);

  return (
    <AuthLayout windowTitle="signin-link">
      {error ? (
        <>
          <Notice tone="error">{error}</Notice>
          {/* Signed in already, /sign-in is closed and the router ignores a move to it. */}
          <Button label="Back to sign in" onPress={() => router.replace(status === 'signedIn' ? '/' : '/sign-in')} />
        </>
      ) : (
        <View style={styles.waiting} accessibilityLiveRegion="polite">
          <ActivityIndicator color={color.brandText} />
          <Text style={styles.text}>Signing you in…</Text>
        </View>
      )}
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  waiting: { flexDirection: 'row', alignItems: 'center', gap: space[3], paddingVertical: space[4] },
  text: { color: color.text, fontSize: size.base },
});
