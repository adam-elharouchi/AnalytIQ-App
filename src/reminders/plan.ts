/**
 * When to remind, and what to say. Plain functions: the phone-side parts
 * (permission, scheduling) are in device.ts, so these rules are tested
 * without a phone.
 *
 * The phone schedules its own reminders (D-069): the app knows the student's
 * time zone and chosen time, asks the server how many cards will be due at
 * each of the next few reminder times, and schedules one notification per day
 * that has something due. Nothing about the study schedule leaves the phone
 * except that question.
 */

/** How many days ahead to schedule. Recomputed on every open, so a week is plenty. */
export const REMINDER_DAYS = 7;

/** The same rough guide Home uses: about 20 seconds a card. */
const SECONDS_PER_CARD = 20;

export type ReminderTime = { hour: number; minute: number };

/** The choices Settings offers. A time picker for one setting is more than it needs. */
export const REMINDER_CHOICES: { label: string; time: ReminderTime }[] = [
  { label: 'Morning · 8:00', time: { hour: 8, minute: 0 } },
  { label: 'Lunch · 12:30', time: { hour: 12, minute: 30 } },
  { label: 'Evening · 18:00', time: { hour: 18, minute: 0 } },
  { label: 'Night · 21:00', time: { hour: 21, minute: 0 } },
];

export const DEFAULT_TIME: ReminderTime = { hour: 18, minute: 0 };

/**
 * The next `days` reminder moments in the phone's own time zone. Today's is
 * included only if it is still ahead, so a reminder never fires late.
 */
export function reminderMoments(now: Date, time: ReminderTime, days = REMINDER_DAYS): Date[] {
  const out: Date[] = [];
  for (let i = 0; out.length < days && i <= days; i++) {
    const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, time.hour, time.minute, 0, 0);
    if (at.getTime() > now.getTime()) out.push(at);
  }
  return out;
}

export type Reminder = { at: Date; title: string; body: string };

/** What a reminder says: how many, and roughly how long. */
export function reminderText(due: number): { title: string; body: string } {
  const minutes = Math.max(1, Math.round((due * SECONDS_PER_CARD) / 60));
  return {
    title: 'Time to review',
    body: `${due} card${due === 1 ? ' is' : 's are'} due — about ${minutes} minute${minutes === 1 ? '' : 's'}.`,
  };
}

/** One reminder per moment that has something due; none for an empty day. */
export function planReminders(forecast: { at: Date; due: number }[]): Reminder[] {
  return forecast.filter((f) => f.due > 0).map((f) => ({ at: f.at, ...reminderText(f.due) }));
}
