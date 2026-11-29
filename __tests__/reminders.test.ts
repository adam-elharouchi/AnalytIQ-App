import { planReminders, reminderMoments, reminderText } from '@/reminders/plan';
import type { ReminderDevice } from '@/reminders/device';
import { DEFAULT_PREFS } from '@/reminders/prefs';
import { refreshReminders } from '@/reminders/refresh';

const at6pm = { hour: 18, minute: 0 };

describe('when reminders fire', () => {
  it("includes today's only while it is still ahead, so one never fires late", () => {
    const morning = new Date(2026, 10, 29, 9, 0);
    const evening = new Date(2026, 10, 29, 19, 0);
    expect(reminderMoments(morning, at6pm)[0]).toEqual(new Date(2026, 10, 29, 18, 0));
    expect(reminderMoments(evening, at6pm)[0]).toEqual(new Date(2026, 10, 30, 18, 0));
  });
  it('schedules a week, at the chosen time in the phone’s own time zone', () => {
    const m = reminderMoments(new Date(2026, 10, 29, 9, 0), at6pm);
    expect(m).toHaveLength(7);
    expect(m.every((d) => d.getHours() === 18 && d.getMinutes() === 0)).toBe(true);
    expect(m[6]).toEqual(new Date(2026, 11, 5, 18, 0));
  });
});

describe('what a reminder says', () => {
  it('says how many and roughly how long', () => {
    expect(reminderText(12).body).toBe('12 cards are due — about 4 minutes.');
    expect(reminderText(1).body).toBe('1 card is due — about 1 minute.');
  });
  it('sends nothing on a day with nothing due', () => {
    const plan = planReminders([
      { at: new Date(1), due: 0 },
      { at: new Date(2), due: 3 },
    ]);
    expect(plan.map((p) => p.at)).toEqual([new Date(2)]);
  });
});

function fakeDevice(permission: 'granted' | 'denied' | 'undetermined' = 'granted') {
  const log: string[] = [];
  const device: ReminderDevice = {
    permission: async () => permission,
    requestPermission: async () => permission,
    cancelAll: async () => void log.push('cancel'),
    schedule: async (r) => void log.push(`schedule ${r.body}`),
  };
  return { device, log };
}

describe('re-planning reminders', () => {
  const now = () => new Date(2026, 10, 29, 9, 0);

  it('asks the server about each reminder time, then replaces the old reminders with ones for due days only', async () => {
    const { device, log } = fakeDevice();
    const forecast = jest.fn(async (at: string[]) => ({ forecast: at.map((t, i) => ({ at: t, due: i === 1 ? 5 : 0 })) }));
    await refreshReminders({ prefs: async () => ({ ...DEFAULT_PREFS, enabled: true }), device, forecast, now });
    expect(forecast.mock.calls[0][0]).toHaveLength(7);
    expect(forecast.mock.calls[0][0][0]).toBe(new Date(2026, 10, 29, 18, 0).toISOString());
    expect(log).toEqual(['cancel', 'schedule 5 cards are due — about 2 minutes.']);
  });
  it('cancels everything and asks nothing when reminders are off', async () => {
    const { device, log } = fakeDevice();
    const forecast = jest.fn();
    await refreshReminders({ prefs: async () => DEFAULT_PREFS, device, forecast, now });
    expect(forecast).not.toHaveBeenCalled();
    expect(log).toEqual(['cancel']);
  });
  it('cancels everything when notifications were turned off in the phone’s settings', async () => {
    const { device, log } = fakeDevice('denied');
    await refreshReminders({ prefs: async () => ({ ...DEFAULT_PREFS, enabled: true }), device, forecast: jest.fn(), now });
    expect(log).toEqual(['cancel']);
  });
  it('keeps the reminders already set when the phone is offline, rather than wiping them', async () => {
    const { device, log } = fakeDevice();
    const forecast = jest.fn().mockRejectedValue(new TypeError('Network request failed'));
    await expect(
      refreshReminders({ prefs: async () => ({ ...DEFAULT_PREFS, enabled: true }), device, forecast, now }),
    ).rejects.toThrow();
    expect(log).toEqual([]);
  });
});
