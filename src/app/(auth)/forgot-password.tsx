import { router } from 'expo-router';
import { useState } from 'react';

import { useSession } from '@/auth/session';
import { AuthLayout } from '@/components/AuthLayout';
import { Button } from '@/components/Button';
import { Notice } from '@/components/Notice';
import { TextField } from '@/components/TextField';
import { TextLink } from '@/components/TextLink';
import { isEmail, messageFor } from '@/lib/errors';

export default function ForgotPassword() {
  const { forgotPassword } = useSession();
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function submit() {
    setError(null);
    if (!isEmail(email)) return setError('Enter the email address you signed up with.');
    setBusy(true);
    try {
      await forgotPassword(email);
      setDone(true);
    } catch (e) {
      setError(messageFor(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout
      windowTitle="reset_password"
      tagline="We'll email you a link to choose a new one."
      footer={<TextLink label="Back to sign in" onPress={() => router.back()} />}>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {done ? (
        // Worded the same whether or not the address has an account, like
        // the API's own answer: a different reply would reveal who signed up.
        <Notice tone="success">If that address has an account, a reset link is on its way. It expires in an hour.</Notice>
      ) : null}
      <TextField
        label="Email"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        textContentType="emailAddress"
        returnKeyType="send"
        onSubmitEditing={submit}
        testID="email"
      />
      <Button label="Email me a reset link" onPress={submit} loading={busy} testID="submit" />
    </AuthLayout>
  );
}
