import { useState } from 'react';
import { router } from 'expo-router';
import { ExternalLink } from 'lucide-react-native';
import { Alert, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { api } from '@/api';
import { API_BASE_URL, APP_VERSION } from '@/api/config';
import { studentApi } from '@/api/student';
import { useSession } from '@/auth/session';
import { Button } from '@/components/Button';
import { clearOfflineCache } from '@/offline/cache';
import { clearPageFiles } from '@/lib/pageFiles';
import { forgetReminders } from '@/reminders';
import { RemindersSettings } from '@/reminders/RemindersSettings';
import { wipeThisPhone } from '@/auth/wipe';
import { flushPending } from '@/review/offline';
import { offlineStore } from '@/review/sqliteStore';
import { color, radius, size, space, touch } from '@/theme/tokens';

/**
 * Account, reminders, the legal pages, and Delete account, which Apple
 * requires inside the app (N6). Deletion has its own screen so the password
 * and the list of what goes are never one stray tap away.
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
          await wipeThisPhone({ clearReviews: () => store.clear(), clearSaved: clearOfflineCache, clearPageFiles, forgetReminders });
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
      <Text style={styles.section}>About</Text>
      <View style={styles.group}>
        <LinkRow label="Privacy Policy" onPress={() => Linking.openURL(`${API_BASE_URL}/privacy`)} testID="privacy" />
        <LinkRow label="Terms of Service" onPress={() => Linking.openURL(`${API_BASE_URL}/terms`)} last testID="terms" />
      </View>
      <Button variant="secondary" label="Sign out" onPress={confirmSignOut} loading={busy} testID="sign-out" />
      <Pressable
        onPress={() => router.push('/delete-account')}
        accessibilityRole="button"
        hitSlop={8}
        style={styles.deleteRow}
        testID="open-delete-account">
        <Text style={styles.deleteText}>Delete account</Text>
      </Pressable>
      <Text style={styles.version}>AnalytIQ {APP_VERSION}</Text>
    </ScrollView>
  );
}

function LinkRow({ label, onPress, last, testID }: { label: string; onPress: () => void; last?: boolean; testID?: string }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="link"
      testID={testID}
      style={({ pressed }) => [styles.row, !last && styles.rowBorder, pressed && styles.pressed]}>
      <Text style={styles.linkLabel}>{label}</Text>
      <ExternalLink color={color.text2} size={16} strokeWidth={2} />
    </Pressable>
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
  linkLabel: { color: color.text, fontSize: size.base, flex: 1 },
  pressed: { backgroundColor: color.card },
  deleteRow: { alignSelf: 'center', minHeight: touch.min, justifyContent: 'center', paddingHorizontal: space[4] },
  deleteText: { color: color.danger, fontSize: size.base, fontWeight: '600' },
});
