/**
 * Home's data. Two rules, both from the first run on production:
 *
 * 1. The newest request wins. Home reloads on every focus, so a slow answer
 *    from an earlier load can land after a fresh one; it is dropped instead
 *    of putting old numbers back on screen.
 * 2. While a scan is still being read or turned into cards, Home checks
 *    again every few seconds (only while it is on screen), so "making
 *    cards…" turns into "ready" and the due count goes up without a pull.
 */
import { useCallback, useEffect, useRef, useState } from "react";

import type { Home, StudentApi } from "@/api/student";
import { messageFor } from "@/lib/errors";

export const HOME_POLL_MS = 4000;

const IN_PROGRESS = new Set(["extracting", "generating", "solving"]);

/** True while any recent scan is still being worked on by the server. */
export function scansInProgress(data: Home | null): boolean {
  return !!data?.recent_sources.some((s) => IN_PROGRESS.has(s.status));
}

export function useHome(calls: Pick<StudentApi, "home">, focused: boolean) {
  const [data, setData] = useState<Home | null>(null);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(0);

  const load = useCallback(async () => {
    const mine = ++latest.current;
    try {
      const next = await calls.home();
      if (mine !== latest.current) return; // a newer load was sent: this one is stale
      setData(next);
      setError(null);
    } catch (e) {
      if (mine !== latest.current) return;
      setError(messageFor(e));
    }
  }, [calls]);

  const busy = scansInProgress(data);
  useEffect(() => {
    if (!focused || !busy) return;
    const t = setInterval(load, HOME_POLL_MS);
    return () => clearInterval(t);
  }, [focused, busy, load]);

  return { data, error, load };
}
