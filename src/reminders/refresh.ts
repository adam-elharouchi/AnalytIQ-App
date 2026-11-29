/**
 * Brings the phone's scheduled reminders in line with the cards due. Run on
 * launch, whenever the app comes back to the screen, after a review session
 * and when the settings change. Always cancels first, so a reminder for
 * cards already reviewed never fires.
 */
import { planReminders, reminderMoments, type Reminder } from './plan';
import type { ReminderDevice } from './device';
import type { ReminderPrefs } from './prefs';

export type RefreshDeps = {
  prefs: () => Promise<ReminderPrefs>;
  device: ReminderDevice;
  forecast: (at: string[]) => Promise<{ forecast: { at: string; due: number }[] }>;
  now?: () => Date;
};

/** Returns what was scheduled, for tests and for the settings screen. */
export async function refreshReminders(deps: RefreshDeps): Promise<Reminder[]> {
  const prefs = await deps.prefs();
  if (!prefs.enabled || (await deps.device.permission()) !== 'granted') {
    await deps.device.cancelAll();
    return [];
  }
  const moments = reminderMoments((deps.now ?? (() => new Date()))(), prefs.time);
  // Ask before cancelling: offline, the reminders already set stay set
  // rather than being wiped with nothing to replace them.
  const { forecast } = await deps.forecast(moments.map((m) => m.toISOString()));
  const plan = planReminders(forecast.map((f, i) => ({ at: moments[i], due: f.due })));
  await deps.device.cancelAll();
  for (const r of plan) await deps.device.schedule(r);
  return plan;
}
