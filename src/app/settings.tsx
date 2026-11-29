import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';

import { api } from '@/api';
import { APP_VERSION } from '@/api/config';
import { studentApi } from '@/api/student';
import { useSession } from '@/auth/session';
import { Button } from '@/components/Button';
import { clearOfflineCache } from '@/offline/cache';
import { forgetReminders } from '@/reminders';
import { RemindersSettings } from '@/reminders/RemindersSettings';
import { flushPending } from '@/review/offline';
import { offlineStore } from '@/review/sqliteStore';
import { color, radius, size, space } from '@/theme/tokens';

/**
 * N2 holds the account basics. Account deletion — which Apple requires in
 * the app, and which the API already supports (D-049/D-050) — joins this
 * screen with the rest of settings in N4, before submission.
 */
export default function SettingsScreen() {
  const { user, signOut } = useSession();
  const [busy, setBusy] = useState(false);

  function confirmSignOut() {
    Alert.alert('Sign out?', 'You can sign back in with your email at any time.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign out',
        style: 'destructive',
        onPress: async () => {
          setBusy(true);
          // Send any ratings made offline while this account is still signed
          // in, then wipe the cards from the phone so the next person to sign
          // in never sees them. The root layout then swaps to sign-in.
          const store = offlineStore();
          const calls = studentApi(api);
          await flushPending(store, (id, r) => calls.review(id, r)).catch(() => undefined);
          await store.clear().catch(() => undefined);
          await clearOfflineCache().catch(() => undefined);
          await forgetReminders();
          await signOut();
        },
      },
    ]);
  }

  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.content}>
      <Text style={styles.section}>Account</Text>
      <View style={styles.group}>
        <Row label="Name" value={user?.name ?? '—'} />
        <Row label="Email" value={user?.email ?? '—'} last />
      </View>
      <RemindersSettings />
      <Button variant="secondary" label="Sign out" onPress={confirmSignOut} loading={busy} testID="sign-out" />
      <Text style={styles.version}>AnalytIQ {APP_VERSION}</Text>
    </ScrollView>
  );
}

function Row({ label, value, last }: { label: string; value: string; last?: boolean }) {
  return (
    <View style={[styles.row, !last && styles.rowBorder]}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: color.bg },
  content: { padding: space[5], gap: space[4] },
  section: {
    color: color.text2,
    fontSize: 13,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  group: {
    backgroundColor: color.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: color.border,
  },
  row: { flexDirection: 'row', padding: space[4], gap: space[4] },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: color.border },
  rowLabel: { color: color.text2, fontSize: size.base, width: 64 },
  rowValue: { color: color.text, fontSize: size.base, flex: 1, textAlign: 'right' },
  version: { color: color.text2, fontSize: size.xs, textAlign: 'center', marginTop: space[4] },
});
