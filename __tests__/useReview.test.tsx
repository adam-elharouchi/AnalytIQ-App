import { act, renderHook, waitFor } from '@testing-library/react-native';

import { ApiError } from '@/api/client';
import type { ReviewCard, StudentApi } from '@/api/student';
import { memoryOfflineStore } from '@/review/offline';
import { useReview } from '@/review/useReview';

const card = (id: string): ReviewCard => ({
  id,
  type: 'basic',
  front: `Q ${id}`,
  back: `A ${id}`,
  source_quote: null,
  course_id: null,
  page_no: 1,
  reps: 0,
  state: 0,
  intervals: {},
});

const offline = () => new ApiError("Can't reach AnalytIQ.", 0, 'network');

function fakeApi(overrides: Partial<StudentApi> = {}): StudentApi & { reviews: [string, number][] } {
  const reviews: [string, number][] = [];
  return {
    reviews,
    home: jest.fn(),
    pageImageUrl: jest.fn(),
    reviewQueue: jest.fn(async () => ({ cards: [card('a'), card('b')], due_total: 2 })),
    review: jest.fn(async (id: string, r: number) => {
      reviews.push([id, r]);
      return { card_id: id, due_at: '' };
    }),
    ...overrides,
  } as StudentApi & { reviews: [string, number][] };
}

it('loads the queue and saves it to the phone', async () => {
  const store = memoryOfflineStore();
  const api = fakeApi();
  const { result } = await renderHook(() => useReview(api, store));
  await waitFor(() => expect(result.current.status).toBe('reviewing'));
  expect((await store.loadQueue()).map((c) => c.id)).toEqual(['a', 'b']);
});

it('sends ratings made offline before loading the queue', async () => {
  const store = memoryOfflineStore();
  await store.addPending('earlier', 4, 1);
  const order: string[] = [];
  const api = fakeApi({
    review: jest.fn(async (id: string) => {
      order.push(`review:${id}`);
      return { card_id: id, due_at: '' };
    }),
    reviewQueue: jest.fn(async () => {
      order.push('queue');
      return { cards: [], due_total: 0 };
    }),
  });
  const { result } = await renderHook(() => useReview(api, store));
  await waitFor(() => expect(result.current.status).toBe('done'));
  expect(order).toEqual(['review:earlier', 'queue']);
});

it('offline, reviews the saved cards and keeps each rating for later', async () => {
  const store = memoryOfflineStore();
  await store.saveQueue([card('saved')]);
  const api = fakeApi({
    reviewQueue: jest.fn(async () => {
      throw offline();
    }),
  });
  const { result } = await renderHook(() => useReview(api, store));
  await waitFor(() => expect(result.current.status).toBe('reviewing'));
  expect(result.current.offline).toBe(true);
  await act(() => result.current.rate(3));
  expect(result.current.status).toBe('done');
  expect(api.review).not.toHaveBeenCalled(); // already known to be offline: no wait on a timeout
  expect((await store.listPending()).map((p) => [p.cardId, p.rating])).toEqual([['saved', 3]]);
});

it('keeps a rating whose send fails mid-session, and moves on', async () => {
  const store = memoryOfflineStore();
  const api = fakeApi({
    review: jest.fn(async () => {
      throw offline();
    }),
  });
  const { result } = await renderHook(() => useReview(api, store));
  await waitFor(() => expect(result.current.status).toBe('reviewing'));
  await act(() => result.current.rate(3));
  expect(result.current.state.index).toBe(1);
  expect((await store.listPending()).map((p) => p.cardId)).toEqual(['a']);
});

it('skips a card the server says is gone, without queueing it', async () => {
  const store = memoryOfflineStore();
  const api = fakeApi({
    review: jest.fn(async (id: string) => {
      if (id === 'a') throw new ApiError('Card not found', 404);
      return { card_id: id, due_at: '' };
    }),
  });
  const { result } = await renderHook(() => useReview(api, store));
  await waitFor(() => expect(result.current.status).toBe('reviewing'));
  await act(() => result.current.rate(3));
  expect(result.current.state.total).toBe(1);
  expect(await store.listPending()).toEqual([]);
});
