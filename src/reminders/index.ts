/** The app's reminder actions, wired to the real phone and API. */
import { api } from '@/api';
import { studentApi } from '@/api/student';

import { phoneReminders } from './device';
import { clearPrefs, loadPrefs } from './prefs';
import { refreshReminders } from './refresh';

/** Re-plan reminders. Never throws: a failed refresh leaves the old ones set. */
export async function refreshNow(): Promise<void> {
  try {
    await refreshReminders({ prefs: loadPrefs, device: phoneReminders, forecast: studentApi(api).forecast });
  } catch {
    // Offline or the server is down: the reminders already set stay set.
  }
}

/** Sign-out: nothing about this student's cards may fire on the next one's phone. */
export async function forgetReminders(): Promise<void> {
  await phoneReminders.cancelAll().catch(() => undefined);
  await clearPrefs();
}
