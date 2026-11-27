/**
 * The review screen's controller: loads the queue (flushing any offline
 * ratings first, so it reflects them), sends ratings, and falls back to
 * the copy on the phone when there is no connection.
 */
import { useCallback, useEffect, useState } from 'react';

import { ApiError } from '@/api/client';
import type { Rating, StudentApi } from '@/api/student';

import { flushPending, isTransient, type OfflineStore } from './offline';
import { afterRating, remaining, skipCurrent, startSession, type SessionState } from './session';

export type ReviewStatus = 'loading' | 'reviewing' | 'done' | 'error';

export function useReview(api: StudentApi, store: OfflineStore) {
  const [state, setState] = useState<SessionState>(() => startSession([]));
  const [status, setStatus] = useState<ReviewStatus>('loading');
  const [offline, setOffline] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  // One rating at a time: a double tap must not rate the next card unseen.
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    // Offline ratings go first, so the queue that comes back reflects them.
    await flushPending(store, (id, r) => api.review(id, r)).catch(() => undefined);
    setMessage(null);
    try {
      const { cards } = await api.reviewQueue();
      await store.saveQueue(cards).catch(() => undefined);
      setOffline(false);
      setState(startSession(cards));
      setStatus(cards.length ? 'reviewing' : 'done');
    } catch (e) {
      if (!isTransient(e)) {
        setMessage('Could not load your cards. Please try again.');
        setStatus('error');
        return;
      }
      const saved = await store.loadQueue().catch(() => []);
      setOffline(true);
      setState(startSession(saved));
      if (saved.length) {
        setMessage("You're offline — reviewing the cards saved on this phone. Ratings sync when you're back.");
        setStatus('reviewing');
      } else {
        setMessage("You're offline and there are no saved cards on this phone yet.");
        setStatus('done');
      }
    }
  }, [api, store]);

  useEffect(() => {
    // Everything load() sets happens after its first await.
    Promise.resolve().then(load);
  }, [load]);

  const rate = useCallback(
    async (rating: Rating) => {
      const s = state;
      const card = s.queue[s.index];
      if (!card || busy) return;
      setBusy(true);
      // A failed send never strands the student on a card: it is queued and
      // the session moves on. Once offline, skip the network until the next
      // load rather than waiting on a timeout for every card.
      let next = afterRating(s, rating);
      try {
        if (offline) throw new ApiError("You're offline", 0, 'network');
        await api.review(card.id, rating);
      } catch (e) {
        if (isTransient(e)) {
          await store.addPending(card.id, rating, Date.now()).catch(() => undefined);
          setOffline(true);
        } else {
          // The card was deleted or edited away since the queue loaded.
          next = skipCurrent(s);
        }
      }
      setState(next);
      store.saveQueue(remaining(next)).catch(() => undefined);
      if (next.index >= next.queue.length) setStatus('done');
      setBusy(false);
    },
    [api, store, state, busy, offline],
  );

  const reload = useCallback(() => {
    setStatus('loading');
    return load();
  }, [load]);

  return { state, status, offline, message, busy, rate, reload };
}
