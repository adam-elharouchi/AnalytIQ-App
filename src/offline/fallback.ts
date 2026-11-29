/**
 * Live data when there is a connection; the copy saved on the phone when
 * there is not (D-069). A refusal from the server (404, 403) is not
 * "offline" and is never papered over with an old copy.
 */
import { isTransient } from '@/review/offline';

export type Cache = {
  load<T>(key: string): Promise<T | null>;
  save(key: string, value: unknown): Promise<void>;
};

export type Fetched<T> = { data: T; offline: boolean };

export async function withOfflineFallback<T>(key: string, fetch: () => Promise<T>, cache: Cache): Promise<Fetched<T>> {
  try {
    const data = await fetch();
    await cache.save(key, data).catch(() => undefined);
    return { data, offline: false };
  } catch (e) {
    if (!isTransient(e)) throw e;
    const saved = await cache.load<T>(key).catch(() => null);
    if (saved === null) throw e;
    return { data: saved, offline: true };
  }
}

export const OFFLINE_NOTE = "You're offline — showing what was saved on this phone.";
