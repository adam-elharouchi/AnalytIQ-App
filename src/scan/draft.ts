/**
 * The pages being collected for one scan, shared by the Scan tab and the
 * camera screen. Plain module state with a subscription, read through
 * useSyncExternalStore: two screens, one list, no extra library.
 */
import { useSyncExternalStore } from 'react';

import { MAX_PAGES } from './upload';

export type DraftPage = { key: string; uri: string };

let pages: DraftPage[] = [];
let counter = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export const draft = {
  get: () => pages,
  /** Adds up to the page limit; returns how many were added. */
  add(uris: string[]): number {
    const room = Math.max(0, MAX_PAGES - pages.length);
    const added = uris.slice(0, room).map((uri) => ({ key: `p${++counter}`, uri }));
    if (added.length) {
      pages = [...pages, ...added];
      emit();
    }
    return added.length;
  },
  remove(key: string) {
    pages = pages.filter((p) => p.key !== key);
    emit();
  },
  clear() {
    pages = [];
    emit();
  },
  subscribe(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
};

export function useDraftPages(): DraftPage[] {
  return useSyncExternalStore(draft.subscribe, draft.get, draft.get);
}
