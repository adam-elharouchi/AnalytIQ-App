import { act, renderHook, waitFor } from '@testing-library/react-native';

import { DEFAULT_PREFS, type ReminderPrefs } from '@/reminders/prefs';
import { useReminderOffer } from '@/reminders/useReminderOffer';

function deps(prefs: ReminderPrefs, answer: 'granted' | 'denied' = 'granted') {
  return {
    load: jest.fn(async () => prefs),
    save: jest.fn(async () => undefined),
    device: { requestPermission: jest.fn(async () => answer) },
    refresh: jest.fn(async () => undefined),
  };
}

it('offers reminders after a first real session, not before', async () => {
  const d = deps(DEFAULT_PREFS);
  const { result, rerender } = await renderHook(({ n }: { n: number }) => useReminderOffer(d, n), {
    initialProps: { n: 0 },
  });
  await waitFor(() => expect(d.load).toHaveBeenCalled());
  expect(result.current.state).toBe('hidden');
  await rerender({ n: 3 });
  expect(result.current.state).toBe('offering');
});

it('never asks again once offered', async () => {
  const d = deps({ ...DEFAULT_PREFS, offered: true });
  const { result } = await renderHook(() => useReminderOffer(d, 5));
  await waitFor(() => expect(d.load).toHaveBeenCalled());
  expect(result.current.state).toBe('hidden');
});

it('turns reminders on and plans them when the student accepts and allows notifications', async () => {
  const d = deps(DEFAULT_PREFS);
  const { result } = await renderHook(() => useReminderOffer(d, 2));
  await waitFor(() => expect(result.current.state).toBe('offering'));
  await act(() => result.current.accept());
  expect(d.save).toHaveBeenCalledWith({ ...DEFAULT_PREFS, offered: true, enabled: true });
  expect(d.refresh).toHaveBeenCalled();
  expect(result.current.state).toBe('accepted');
});

it('records the offer but leaves reminders off when notifications are refused', async () => {
  const d = deps(DEFAULT_PREFS, 'denied');
  const { result } = await renderHook(() => useReminderOffer(d, 2));
  await waitFor(() => expect(result.current.state).toBe('offering'));
  await act(() => result.current.accept());
  expect(d.save).toHaveBeenCalledWith({ ...DEFAULT_PREFS, offered: true, enabled: false });
  expect(result.current.state).toBe('blocked');
});
