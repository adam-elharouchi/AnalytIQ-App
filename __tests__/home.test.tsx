import { act, renderHook, waitFor } from '@testing-library/react-native';

import type { Home } from '@/api/student';
import { HOME_POLL_MS, scansInProgress, useHome } from '@/home/useHome';

const home = (due: number, status = 'ready'): Home => ({
  due_today: due,
  reviewed_today: 0,
  daily_goal: 20,
  streak_days: 0,
  recent_sources: [{ id: 's1', title: 'Lecture 4', status, page_count: 2 }],
});

/** A promise the test resolves when it chooses, to order responses. */
function later<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}

describe('Home data', () => {
  afterEach(() => jest.useRealTimers());

  it('keeps the newest answer when an older, slower one lands after it', async () => {
    const slow = later<Home>();
    const fast = later<Home>();
    const calls = { home: jest.fn().mockReturnValueOnce(slow.promise).mockReturnValueOnce(fast.promise) };
    const { result } = await renderHook(() => useHome(calls, true));

    let first!: Promise<void>, second!: Promise<void>;
    await act(async () => {
      first = result.current.load(); // e.g. the focus before the student left
      second = result.current.load(); // the focus on coming back
    });
    await act(async () => {
      fast.resolve(home(24));
      await second;
    });
    await act(async () => {
      slow.resolve(home(3));
      await first;
    });
    expect(result.current.data?.due_today).toBe(24);
  });

  it('checks again while a scan is still being made into cards, and stops once it is ready', async () => {
    jest.useFakeTimers();
    const calls = { home: jest.fn().mockResolvedValueOnce(home(3, 'generating')).mockResolvedValue(home(6, 'ready')) };
    const { result } = await renderHook(() => useHome(calls, true));
    await act(() => result.current.load());
    expect(result.current.data?.recent_sources[0].status).toBe('generating');

    await act(async () => {
      jest.advanceTimersByTime(HOME_POLL_MS);
    });
    await waitFor(() => expect(result.current.data?.due_today).toBe(6));

    const after = calls.home.mock.calls.length;
    await act(async () => {
      jest.advanceTimersByTime(HOME_POLL_MS * 3);
    });
    expect(calls.home.mock.calls.length).toBe(after);
  });

  it('does not poll while Home is not on screen', async () => {
    jest.useFakeTimers();
    const calls = { home: jest.fn().mockResolvedValue(home(3, 'extracting')) };
    const { result } = await renderHook(() => useHome(calls, false));
    await act(() => result.current.load());
    await act(async () => {
      jest.advanceTimersByTime(HOME_POLL_MS * 3);
    });
    expect(calls.home).toHaveBeenCalledTimes(1);
  });

  it('knows which statuses mean the server is still working', () => {
    expect(scansInProgress(home(0, 'extracting'))).toBe(true);
    expect(scansInProgress(home(0, 'generating'))).toBe(true);
    expect(scansInProgress(home(0, 'ready'))).toBe(false);
    expect(scansInProgress(home(0, 'failed'))).toBe(false);
    expect(scansInProgress(null)).toBe(false);
  });
});
