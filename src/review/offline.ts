/**
 * Review without a signal (docs/NATIVE_APP_PLAN.md N3).
 *
 * Two pieces, as in the PWA (static/js/student-review.js):
 *  - the due queue is kept on the phone, so the app opens to cards offline;
 *  - a rating that could not be sent is kept and replayed later, in order.
 *
 * The server stays the authority: a replayed rating goes through the same
 * endpoint and FSRS schedules it there.
 *
 * One deliberate change from the PWA (D-059). The PWA stops at the first
 * failed replay to keep order, but "failed" included permanent refusals: a
 * card deleted since it was rated gets a 404 forever, and every rating behind
 * it was stuck for good. Here a definite refusal is dropped and replay goes
 * on; only "try again later" failures stop it.
 */
import { ApiError } from '@/api/client';
import type { Rating, ReviewCard } from '@/api/student';

export type PendingRating = { id: number; cardId: string; rating: Rating; at: number };

export interface OfflineStore {
  saveQueue(cards: ReviewCard[]): Promise<void>;
  loadQueue(): Promise<ReviewCard[]>;
  addPending(cardId: string, rating: Rating, at: number): Promise<void>;
  /** Oldest first. */
  listPending(): Promise<PendingRating[]>;
  removePending(id: number): Promise<void>;
  clear(): Promise<void>;
}

/** Worth keeping and trying again: no connection, server trouble, too many requests, signed out. */
export function isTransient(e: unknown): boolean {
  if (!(e instanceof ApiError)) return true;
  return e.status === 0 || e.status === 401 || e.status === 408 || e.status === 429 || e.status >= 500;
}

export type FlushResult = { sent: number; dropped: number; remaining: number };

/**
 * Replay queued ratings oldest first. Stops at the first transient failure,
 * so order is kept and nothing is sent twice; drops a rating the server
 * definitely refuses, so one bad item cannot block the rest.
 */
export async function flushPending(
  store: OfflineStore,
  send: (cardId: string, rating: Rating) => Promise<unknown>,
): Promise<FlushResult> {
  const pending = await store.listPending();
  let sent = 0;
  let dropped = 0;
  for (let i = 0; i < pending.length; i++) {
    const item = pending[i];
    try {
      await send(item.cardId, item.rating);
      sent += 1;
    } catch (e) {
      if (isTransient(e)) return { sent, dropped, remaining: pending.length - i };
      dropped += 1;
    }
    await store.removePending(item.id);
  }
  return { sent, dropped, remaining: 0 };
}

/** For tests, and a fallback if SQLite cannot open. */
export function memoryOfflineStore(): OfflineStore {
  let queue: ReviewCard[] = [];
  let pending: PendingRating[] = [];
  let next = 1;
  return {
    saveQueue: async (cards) => void (queue = [...cards]),
    loadQueue: async () => [...queue],
    addPending: async (cardId, rating, at) => void pending.push({ id: next++, cardId, rating, at }),
    listPending: async () => [...pending],
    removePending: async (id) => void (pending = pending.filter((p) => p.id !== id)),
    clear: async () => {
      queue = [];
      pending = [];
    },
  };
}
