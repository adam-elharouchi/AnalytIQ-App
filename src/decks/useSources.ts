/**
 * The Decks list's data, with Home's two rules (see useHome): the newest
 * request wins, and while any scan is still being worked on the list checks
 * again every few seconds — only while it is on screen.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

import type { SourceSummary, StudentApi } from '@/api/student';
import { messageFor } from '@/lib/errors';
import { offlineCache } from '@/offline/cache';
import { withOfflineFallback, type Cache } from '@/offline/fallback';

import { anyInProgress } from './view';

export const SOURCES_POLL_MS = 4000;

export function useSources(calls: Pick<StudentApi, 'sources'>, focused: boolean, cache: Cache = offlineCache) {
  const [sources, setSources] = useState<SourceSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);
  const latest = useRef(0);

  const load = useCallback(async () => {
    const mine = ++latest.current;
    try {
      const next = await withOfflineFallback('sources', () => calls.sources(), cache);
      if (mine !== latest.current) return;
      setSources(next.data.sources);
      setOffline(next.offline);
      setError(null);
    } catch (e) {
      if (mine !== latest.current) return;
      setError(messageFor(e));
    }
  }, [calls, cache]);

  // Offline, the saved list is not going to change: no point re-checking.
  const busy = !offline && anyInProgress(sources);
  useEffect(() => {
    if (!focused || !busy) return;
    const t = setInterval(load, SOURCES_POLL_MS);
    return () => clearInterval(t);
  }, [focused, busy, load]);

  return { sources, error, offline, load };
}
