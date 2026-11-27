import { ApiError } from '@/api/client';
import type { ReviewCard } from '@/api/student';
import { flushPending, isTransient, memoryOfflineStore } from '@/review/offline';
import {
  afterRating,
  cardTitle,
  current,
  humanInterval,
  progress,
  remaining,
  skipCurrent,
  startSession,
} from '@/review/session';

const card = (id: string, extra: Partial<ReviewCard> = {}): ReviewCard => ({
  id,
  type: 'basic',
  front: `Q ${id}`,
  back: `A ${id}`,
  source_quote: null,
  course_id: null,
  page_no: 12,
  reps: 0,
  state: 0,
  intervals: { again: 1, hard: 8, good: 2880, easy: 7200 },
  ...extra,
});

describe('a review session', () => {
  it('brings an "Again" card back later in the same session', () => {
    let s = startSession([card('a'), card('b')]);
    s = afterRating(s, 1); // a: Again
    expect(current(s)?.id).toBe('b');
    s = afterRating(s, 3); // b: Good
    expect(current(s)?.id).toBe('a');
    s = afterRating(s, 3);
    expect(current(s)).toBeNull();
    expect(s.reviewed).toBe(3);
  });

  it('caps progress at 100% even with repeats', () => {
    let s = startSession([card('a')]);
    s = afterRating(s, 1);
    s = afterRating(s, 3);
    expect(progress(s)).toBe(1);
  });

  it('leaves out a card the server no longer has, without counting it', () => {
    let s = startSession([card('a'), card('b')]);
    s = skipCurrent(s);
    expect(current(s)?.id).toBe('b');
    expect(s.total).toBe(1);
    expect(s.reviewed).toBe(0);
  });

  it('saves each remaining card once', () => {
    let s = startSession([card('a'), card('b')]);
    s = afterRating(s, 1); // a goes to the back
    expect(remaining(s).map((c) => c.id)).toEqual(['b', 'a']);
  });
});

describe('how a card is labelled', () => {
  it('names the source and page when the server sends them', () => {
    expect(cardTitle(card('a', { source_title: 'lecture_04.pdf' }))).toBe('lecture_04.pdf · p.12');
  });
  it('falls back to the page alone', () => {
    expect(cardTitle(card('a'))).toBe('p.12');
    expect(cardTitle(card('a', { page_no: null }))).toBe('card');
  });
  it.each([
    [1, '1m'],
    [90, '2h'],
    [2880, '2d'],
    [60 * 24 * 60, '2mo'],
    [60 * 24 * 400, '1.1y'],
  ])('%i minutes → %s', (m, s) => expect(humanInterval(m)).toBe(s));
});

describe('replaying ratings made offline', () => {
  it('sends them oldest first and empties the queue', async () => {
    const store = memoryOfflineStore();
    await store.addPending('a', 3, 1);
    await store.addPending('b', 1, 2);
    const sent: string[] = [];
    const r = await flushPending(store, async (id) => void sent.push(id));
    expect(sent).toEqual(['a', 'b']);
    expect(r).toEqual({ sent: 2, dropped: 0, remaining: 0 });
    expect(await store.listPending()).toEqual([]);
  });

  it('stops at a connection failure and keeps the rest, in order', async () => {
    const store = memoryOfflineStore();
    await store.addPending('a', 3, 1);
    await store.addPending('b', 3, 2);
    const r = await flushPending(store, async () => {
      throw new ApiError("Can't reach AnalytIQ.", 0, 'network');
    });
    expect(r.remaining).toBe(2);
    expect((await store.listPending()).map((p) => p.cardId)).toEqual(['a', 'b']);
  });

  it('drops a rating the server definitely refuses, so it cannot block the rest', async () => {
    // The PWA bug: a card deleted after it was rated offline answers 404
    // forever, and its queue stopped there for good.
    const store = memoryOfflineStore();
    await store.addPending('deleted', 3, 1);
    await store.addPending('b', 3, 2);
    const sent: string[] = [];
    const r = await flushPending(store, async (id) => {
      if (id === 'deleted') throw new ApiError('Card not found', 404);
      sent.push(id);
    });
    expect(sent).toEqual(['b']);
    expect(r).toEqual({ sent: 1, dropped: 1, remaining: 0 });
  });

  it.each([
    [0, true],
    [401, true],
    [429, true],
    [503, true],
    [400, false],
    [404, false],
  ])('status %i is worth retrying: %s', (status, expected) => {
    expect(isTransient(new ApiError('x', status))).toBe(expected);
  });
});
