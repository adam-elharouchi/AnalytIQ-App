/**
 * Delete account (Apple requires it in the app). The server deletes the
 * photos first, then every row (D-050); this screen asks for the password,
 * which a sign-in under ten minutes old may stand in for (D-049).
 */
import { useMemo, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';

import { api } from '@/api';
import { authApi } from '@/auth/authApi';
import { deleteAccount, deleteErrorMessage } from '@/auth/deleteAccount';
import { useSession } from '@/auth/session';
import { wipeThisPhone } from '@/auth/wipe';
import { Button } from '@/components/Button';
import { Notice } from '@/components/Notice';
import { TextField } from '@/components/TextField';
import { clearPageFiles } from '@/lib/pageFiles';
import { clearOfflineCache } from '@/offline/cache';
import { forgetReminders } from '@/reminders';
import { offlineStore } from '@/review/sqliteStore';
import { color, size, space } from '@/theme/tokens';

const GOES = [
  'Every scan, with its photos and PDFs',
  'Your cards, practice questions and answers',
  'Your solutions and your review history',
  'Your account, so you can no longer sign in',
];

export default function DeleteAccount() {
  const { user, signOut } = useSession();
  const calls = useMemo(() => authApi(api), []);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function confirm() {
    Alert.alert('Delete your account?', "Everything listed will be deleted for good. This can't be undone.", [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: run },
    ]);
  }

  async function run() {
    setBusy(true);
    setError(null);
    try {
      await deleteAccount(
        {
          deleteAccount: calls.deleteAccount,
          wipe: () =>
            wipeThisPhone({
              clearReviews: () => offlineStore().clear(),
              clearSaved: clearOfflineCache,
              clearPageFiles,
              forgetReminders,
            }),
          signOut,
        },
        password,
      );
      // Signed out: the root layout swaps to sign-in.
    } catch (e) {
      setError(deleteErrorMessage(e));
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView style={styles.page} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.lead}>
          {`Deleting ${user?.email ?? 'your account'} removes everything AnalytIQ holds for you:`}
        </Text>
        <View style={styles.list}>
          {GOES.map((g) => (
            <Text key={g} style={styles.item}>
              {`•  ${g}`}
            </Text>
          ))}
        </View>
        <Text style={styles.meta}>It happens straight away and cannot be undone.</Text>

        {error ? <Notice tone="error">{error}</Notice> : null}

        <TextField
          label="Your password"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoCapitalize="none"
          autoComplete="current-password"
          textContentType="password"
          editable={!busy}
          testID="delete-password"
        />
        <Text style={styles.meta}>
          Signed in with an email link in the last 10 minutes? You can leave this blank.
        </Text>
        <View style={styles.gap} />
        <Button variant="danger" label="Delete my account" onPress={confirm} loading={busy} testID="delete-account" />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: color.bg },
  content: { padding: space[5], gap: space[3] },
  lead: { color: color.text, fontSize: size.base, lineHeight: 23 },
  list: { gap: space[1], paddingLeft: space[1] },
  item: { color: color.text, fontSize: size.sm, lineHeight: 21 },
  meta: { color: color.text2, fontSize: 13, lineHeight: 19 },
  gap: { height: space[2] },
});
