/** Settings → Reminders: on or off, and what time of day. */
import { useCallback, useEffect, useState } from 'react';
import { Linking, Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { color, radius, size, space, touch, weight } from '@/theme/tokens';

import { refreshNow } from '.';
import { phoneReminders, type Permission } from './device';
import { REMINDER_CHOICES, type ReminderTime } from './plan';
import { loadPrefs, savePrefs, type ReminderPrefs } from './prefs';

const same = (a: ReminderTime, b: ReminderTime) => a.hour === b.hour && a.minute === b.minute;

export function RemindersSettings() {
  const [prefs, setPrefs] = useState<ReminderPrefs | null>(null);
  const [permission, setPermission] = useState<Permission>('undetermined');

  useEffect(() => {
    let alive = true;
    Promise.all([loadPrefs(), phoneReminders.permission()]).then(([p, perm]) => {
      if (!alive) return;
      setPrefs(p);
      setPermission(perm);
    });
    return () => {
      alive = false;
    };
  }, []);

  const update = useCallback(async (next: ReminderPrefs) => {
    setPrefs(next);
    await savePrefs(next);
    await refreshNow();
  }, []);

  async function toggle(on: boolean) {
    if (!prefs) return;
    if (on && permission !== 'granted') {
      const answer = await phoneReminders.requestPermission();
      setPermission(answer);
      if (answer !== 'granted') return; // the switch stays off; the line below says why
    }
    await update({ ...prefs, enabled: on, offered: true });
  }

  if (!prefs) return null;
  const blocked = permission === 'denied';

  return (
    <View style={styles.wrap}>
      <Text style={styles.section}>Reminders</Text>
      <View style={styles.group}>
        <View style={styles.row}>
          <View style={styles.rowText}>
            <Text style={styles.label}>Review reminders</Text>
            <Text style={styles.hint}>One a day, only when cards are due.</Text>
          </View>
          <Switch
            value={prefs.enabled && permission === 'granted'}
            onValueChange={toggle}
            disabled={blocked}
            trackColor={{ true: color.brand, false: color.card }}
            accessibilityLabel="Review reminders"
            testID="reminders-switch"
          />
        </View>
        {blocked ? (
          <View style={styles.blocked}>
            <Text style={styles.hint}>{"Notifications are off for AnalytIQ in your phone's settings."}</Text>
            <Pressable onPress={() => Linking.openSettings()} accessibilityRole="button" hitSlop={8}>
              <Text style={styles.link}>Open Settings</Text>
            </Pressable>
          </View>
        ) : null}
        {prefs.enabled && permission === 'granted' ? (
          <View style={styles.choices} accessibilityRole="radiogroup">
            {REMINDER_CHOICES.map((c) => {
              const on = same(c.time, prefs.time);
              return (
                <Pressable
                  key={c.label}
                  onPress={() => update({ ...prefs, time: c.time })}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  style={[styles.choice, on && styles.choiceOn]}
                  testID={`reminder-time-${c.time.hour}`}>
                  <Text style={[styles.choiceText, on && styles.choiceTextOn]}>{c.label}</Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space[2] },
  section: { color: color.text2, fontSize: 13, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.8 },
  group: { backgroundColor: color.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: color.border, padding: space[4], gap: space[3] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  rowText: { flex: 1, gap: 2 },
  label: { color: color.text, fontSize: size.base, fontWeight: weight.semibold },
  hint: { color: color.text2, fontSize: 13, lineHeight: 18 },
  blocked: { gap: space[1] },
  link: { color: color.brandText, fontSize: size.sm, fontWeight: weight.semibold },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  choice: {
    minHeight: touch.min,
    justifyContent: 'center',
    paddingHorizontal: space[3],
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: color.border,
  },
  choiceOn: { borderColor: color.brand, backgroundColor: color.brandTint },
  choiceText: { color: color.text2, fontSize: size.sm },
  choiceTextOn: { color: color.text, fontWeight: weight.semibold },
});
