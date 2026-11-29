/**
 * Short answers saved but not marked — after the daily marking limit, or
 * while the model was down. Home lists them so they can be marked later.
 */
import { useCallback, useRef, useState } from 'react';

import type { StudentApi, UnmarkedAttempt } from '@/api/student';
import { messageFor } from '@/lib/errors';

import { verdict } from './marking';

/** What happened to one answer the student asked to mark. */
export type MarkOutcome = { kind: 'marked'; label: string; feedback: string | null } | { kind: 'error'; message: string };

export function useUnmarked(calls: Pick<StudentApi, 'unmarkedAttempts' | 'markAttempt'>) {
  const [attempts, setAttempts] = useState<UnmarkedAttempt[]>([]);
  const [outcomes, setOutcomes] = useState<Record<string, MarkOutcome>>({});
  const [marking, setMarking] = useState<string | null>(null);
  const latest = useRef(0);

  const load = useCallback(async () => {
    const mine = ++latest.current;
    try {
      const { attempts: list } = await calls.unmarkedAttempts();
      if (mine === latest.current) setAttempts(list);
    } catch {
      // Home has its own error line; a missing extra list is not worth a second one.
    }
  }, [calls]);

  /** One at a time: each is a paid AI call against the daily limit. */
  const mark = useCallback(
    async (id: string) => {
      if (marking) return;
      setMarking(id);
      try {
        const r = await calls.markAttempt(id);
        const v = verdict({ ...r, pending: false });
        setOutcomes((o) => ({ ...o, [id]: { kind: 'marked', label: v.label, feedback: r.feedback } }));
      } catch (e) {
        setOutcomes((o) => ({ ...o, [id]: { kind: 'error', message: messageFor(e) } }));
      } finally {
        setMarking(null);
      }
    },
    [calls, marking],
  );

  return { attempts, outcomes, marking, load, mark };
}
