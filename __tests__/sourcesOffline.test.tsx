import { act, renderHook } from '@testing-library/react-native';

import { ApiError } from '@/api/client';
import type { SourceSummary } from '@/api/student';
import { SOURCES_POLL_MS, useSources } from '@/decks/useSources';

jest.mock('@/offline/cache', () => ({ offlineCache: { load: async () => null, save: async () => undefined } }));

const making: SourceSummary = {
  id: 's1', title: null, mode: 'page', kind: 'photos', status: 'generating', page_count: 1, course: null,
  created_at: new Date().toISOString(), updated_at: new Date().toISOString(), cards: 0, exercises: 0, solutions: 0,
};

it('shows the saved list offline, and does not keep re-checking it', async () => {
  jest.useFakeTimers();
  const cache = { load: async () => ({ sources: [making] }) as never, save: async () => undefined };
  const calls = { sources: jest.fn().mockRejectedValue(new ApiError("You're offline", 0, 'network')) };
  const { result } = await renderHook(() => useSources(calls, true, cache));
  await act(() => result.current.load());
  expect(result.current.offline).toBe(true);
  expect(result.current.sources).toEqual([making]);
  const before = calls.sources.mock.calls.length;
  await act(async () => {
    jest.advanceTimersByTime(SOURCES_POLL_MS * 3);
  });
  expect(calls.sources.mock.calls.length).toBe(before);
  jest.useRealTimers();
});
