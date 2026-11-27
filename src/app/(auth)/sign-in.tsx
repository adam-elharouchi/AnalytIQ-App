import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { api } from '@/api';
import { authApi } from '@/auth/authApi';
import { useSession } from '@/auth/session';
import { AuthLayout } from '@/components/AuthLayout';
import { Button } from '@/components/Button';
import { Notice } from '@/components/Notice';
import { TextField } from '@/components/TextField';
import { TextLink } from '@/components/TextLink';
import { isEmail, messageFor } from '@/lib/errors';
import { space } from '@/theme/tokens';

type Mode = 'link' | 'password';

export default function SignIn() {
  const { signIn, requestMagicLink } = useSession();
  const calls = useMemo(() => authApi(api), []);
  // Assume email links work until the server says otherwise; a deployment
  // without email gets the password form straight away.
  const [linkAvailable, setLinkAvailable] = useState(true);
  const [mode, setMode] = useState<Mode>('link');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);

  useEffect(() => {
    calls
      .signinMethods()
      .then((m) => {
        if (!m.magic_link) {
          setLinkAvailable(false);
          setMode('password');
        }
      })
      .catch(() => undefined);
  }, [calls]);

  async function submit() {
    setError(null);
    setSent(null);
    if (!isEmail(email)) return setError('Enter the email address you signed up with.');
    if (mode === 'password' && !password) return setError('Enter your password.');
    setBusy(true);
    try {
      if (mode === 'link') setSent(await requestMagicLink(email));
      else await signIn(email, password); // the layout swaps to the tabs on success
    } catch (e) {
      setError(messageFor(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout
      windowTitle="sign_in"
      footer={
        <TextLink prefix="New here?" label="Create an account" onPress={() => router.push('/sign-up')} testID="to-sign-up" />
      }>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {sent ? <Notice tone="success">{`${sent} Open it on this phone to sign in.`}</Notice> : null}

      <TextField
        label="Email"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        textContentType="emailAddress"
        returnKeyType={mode === 'link' ? 'send' : 'next'}
        onSubmitEditing={mode === 'link' ? submit : undefined}
        testID="email"
      />
      {mode === 'password' ? (
        <TextField
          label="Password"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete="current-password"
          textContentType="password"
          returnKeyType="go"
          onSubmitEditing={submit}
          testID="password"
        />
      ) : null}

      <View style={styles.actions}>
        <Button
          label={mode === 'link' ? 'Email me a sign-in link' : 'Sign in'}
          onPress={submit}
          loading={busy}
          testID="submit"
        />
        {linkAvailable ? (
          <Button
            variant="secondary"
            label={mode === 'link' ? 'Use a password instead' : 'Email me a link instead'}
            onPress={() => {
              setError(null);
              setSent(null);
              setMode(mode === 'link' ? 'password' : 'link');
            }}
            testID="toggle-mode"
          />
        ) : null}
      </View>
      {mode === 'password' ? (
        <TextLink label="Forgot your password?" onPress={() => router.push('/forgot-password')} />
      ) : null}
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  actions: { gap: space[3], marginBottom: space[2] },
});
