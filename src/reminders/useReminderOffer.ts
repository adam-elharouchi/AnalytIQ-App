/**
 * The one-time offer at the end of a first review session: Apple's advice is
 * to ask for notifications when the reason is obvious, not at first launch.
 * Declining is remembered, so it is never asked again; Settings can turn
 * reminders on later.
 */
import { useCallback, useEffect, useState } from 'react';

import type { ReminderDevice } from './device';
import { DEFAULT_PREFS, type ReminderPrefs } from './prefs';

export type OfferDeps = {
  load: () => Promise<ReminderPrefs>;
  save: (p: ReminderPrefs) => Promise<void>;
  device: Pick<ReminderDevice, 'requestPermission'>;
  refresh: () => Promise<void>;
};

export type OfferState = 'hidden' | 'offering' | 'accepted' | 'blocked';

export function useReminderOffer(deps: OfferDeps, reviewed: number) {
  const [prefs, setPrefs] = useState<ReminderPrefs | null>(null);
  const [answer, setAnswer] = useState<'accepted' | 'blocked' | 'declined' | null>(null);
  const { load, save, device, refresh } = deps;

  useEffect(() => {
    let alive = true;
    load()
      .then((p) => alive && setPrefs(p))
      .catch(() => alive && setPrefs(DEFAULT_PREFS));
    return () => {
      alive = false;
    };
  }, [load]);

  const accept = useCallback(async () => {
    const answer = await device.requestPermission();
    const next = { ...(prefs ?? DEFAULT_PREFS), offered: true, enabled: answer === 'granted' };
    await save(next);
    setPrefs(next);
    setAnswer(answer === 'granted' ? 'accepted' : 'blocked');
    if (answer === 'granted') await refresh();
  }, [device, prefs, refresh, save]);

  const decline = useCallback(async () => {
    const next = { ...(prefs ?? DEFAULT_PREFS), offered: true };
    await save(next);
    setPrefs(next);
    setAnswer('declined');
  }, [prefs, save]);

  // Only after real reviewing, and only once ever: worked out, not stored.
  const state: OfferState =
    answer === 'accepted' || answer === 'blocked'
      ? answer
      : answer === null && prefs !== null && !prefs.offered && reviewed > 0
        ? 'offering'
        : 'hidden';

  return { state, time: (prefs ?? DEFAULT_PREFS).time, accept, decline };
}
