/**
 * Where a password-reset email lands. The API emails
 * https://myanalytiq.com/reset-password.html?token=…&email=… —
 * +native-intent.tsx strips the ".html" so it routes here.
 */
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { useSession } from '@/auth/session';
import { AuthLayout } from '@/components/AuthLayout';
import { Button } from '@/components/Button';
import { Notice } from '@/components/Notice';
import { TextField } from '@/components/TextField';
import { TextLink } from '@/components/TextLink';
import { messageFor } from '@/lib/errors';

const MIN_PASSWORD = 8;

export default function ResetPassword() {
  const { token, email } = useLocalSearchParams<{ token?: string; email?: string }>();
  const { resetPassword, signOut, status } = useSession();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(
    token && email ? null : 'That reset link is incomplete. Request a new one.',
  );
  const [done, setDone] = useState(false);

  // Signed in already, /sign-in is closed and the router ignores a move to it.
  const leave = () => router.replace(status === 'signedIn' ? '/' : '/sign-in');

  async function submit() {
    setError(null);
    if (password.length < MIN_PASSWORD) return setError(`Use at least ${MIN_PASSWORD} characters.`);
    setBusy(true);
    try {
      await resetPassword(String(token), String(email), password);
      setDone(true);
      // The server revokes every session on a reset (token_version), so the
      // tokens on this phone are dead too. Clear them rather than wait for a 401.
      if (status === 'signedIn') await signOut();
    } catch (e) {
      setError(messageFor(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout
      windowTitle="new_password"
      tagline={email ? String(email) : undefined}
      footer={done ? undefined : <TextLink label="Back to sign in" onPress={leave} />}>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {done ? (
        <>
          <Notice tone="success">Password changed. Sign in with your new password.</Notice>
          <Button label="Sign in" onPress={() => router.replace('/sign-in')} testID="to-sign-in" />
        </>
      ) : (
        <>
          <TextField
            label="New password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoComplete="new-password"
            textContentType="newPassword"
            returnKeyType="go"
            onSubmitEditing={submit}
            editable={!!token && !!email}
            testID="password"
          />
          <Button label="Save new password" onPress={submit} loading={busy} disabled={!token || !email} testID="submit" />
        </>
      )}
    </AuthLayout>
  );
}
