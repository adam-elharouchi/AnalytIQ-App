import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useSession } from '@/auth/session';
import { AuthLayout } from '@/components/AuthLayout';
import { Button } from '@/components/Button';
import { Notice } from '@/components/Notice';
import { TextField } from '@/components/TextField';
import { TextLink } from '@/components/TextLink';
import { isEmail, messageFor } from '@/lib/errors';
import { space } from '@/theme/tokens';

/** Matches MIN_PASSWORD_LENGTH in the API's config.py. */
const MIN_PASSWORD = 8;

export default function SignUp() {
  const { signUp } = useSession();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);

  async function submit() {
    setError(null);
    if (!name.trim()) return setError('Tell us your name.');
    if (!isEmail(email)) return setError('Enter a valid email address.');
    if (password.length < MIN_PASSWORD) return setError(`Use at least ${MIN_PASSWORD} characters for your password.`);
    setBusy(true);
    try {
      setPending(await signUp(name, email, password));
    } catch (e) {
      setError(messageFor(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout
      windowTitle="sign_up"
      tagline="Make cards from your own slides."
      footer={<TextLink prefix="Have an account?" label="Sign in" onPress={() => router.back()} />}>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {pending ? <Notice tone="info">{pending}</Notice> : null}
      <TextField label="Name" value={name} onChangeText={setName} autoComplete="name" textContentType="name" testID="name" />
      <TextField
        label="Email"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        textContentType="emailAddress"
        testID="email"
      />
      <TextField
        label="Password"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="go"
        onSubmitEditing={submit}
        testID="password"
      />
      <View style={styles.actions}>
        <Button label="Create account" onPress={submit} loading={busy} testID="submit" />
      </View>
    </AuthLayout>
  );
}

const styles = StyleSheet.create({ actions: { marginTop: space[1] } });
