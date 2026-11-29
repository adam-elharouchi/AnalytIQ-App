/**
 * The student's reminder settings, kept on the phone. Not secret, but the
 * Keychain is already the app's small key-value store, so it lives there.
 */
import * as SecureStore from 'expo-secure-store';

import { DEFAULT_TIME, type ReminderTime } from './plan';

export type ReminderPrefs = {
  enabled: boolean;
  time: ReminderTime;
  /** True once the app has offered reminders, so it never asks twice. */
  offered: boolean;
};

const KEY = 'analytiq.reminders';
export const DEFAULT_PREFS: ReminderPrefs = { enabled: false, time: DEFAULT_TIME, offered: false };

export async function loadPrefs(): Promise<ReminderPrefs> {
  try {
    const raw = await SecureStore.getItemAsync(KEY);
    return raw ? { ...DEFAULT_PREFS, ...(JSON.parse(raw) as Partial<ReminderPrefs>) } : DEFAULT_PREFS;
  } catch {
    return DEFAULT_PREFS;
  }
}

export async function savePrefs(p: ReminderPrefs): Promise<void> {
  await SecureStore.setItemAsync(KEY, JSON.stringify(p));
}

export async function clearPrefs(): Promise<void> {
  await SecureStore.deleteItemAsync(KEY).catch(() => undefined);
}
