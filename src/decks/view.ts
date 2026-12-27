/**
 * What the Decks list and a deck screen show, as plain functions so the
 * rules can be tested without rendering anything.
 */
import type { Deck, SourceSummary } from '@/api/student';
import { STALLED_MAKING } from '@/scan/progress';

const IN_PROGRESS = new Set(['extracting', 'generating', 'solving']);

/**
 * How long a scan can sit in progress and still be worth checking on. A scan
 * stuck since an outage stays "Reading…" for good (production had four after
 * the queue broke, D-060); without this the list would re-check every few
 * seconds for as long as it is open.
 *
 * Timed from when the status last changed, not from when the scan was made:
 * an old scan retried today is live work. Timed from creation, the retried
 * scans never refreshed and read "Making cards…" after the cards were made
 * (found retrying the four stuck scans, D-068).
 */
export const LIVE_FOR_MS = 30 * 60 * 1000;

/** True while the server is still working on a recent scan in the list. */
export function anyInProgress(sources: SourceSummary[] | null, now = Date.now()): boolean {
  return !!sources?.some((s) => {
    if (!IN_PROGRESS.has(s.status)) return false;
    const since = s.updated_at ?? s.created_at;
    const started = since ? Date.parse(since) : NaN;
    return Number.isNaN(started) || now - started < LIVE_FOR_MS;
  });
}

/** The API's source statuses, in words. */
export function statusLabel(status: string): string {
  switch (status) {
    case 'ready':
      return 'Ready';
    case 'extracting':
      return 'Reading…';
    case 'generating':
      return 'Making cards…';
    case 'solving':
      return 'Solving…';
    case 'failed':
      return 'Needs attention';
    default:
      return 'Not started';
  }
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** The line under a scan's title: what it produced, not just its size. */
export function summary(s: SourceSummary): string {
  let line: string;
  if (s.mode === 'problem') {
    line = s.solutions ? plural(s.solutions, 'solution') : 'No solution yet';
  } else {
    const parts = [plural(s.page_count, 'page')];
    if (s.status === 'ready') {
      if (s.cards || s.exercises) {
        if (s.cards) parts.push(plural(s.cards, 'card'));
        if (s.exercises) parts.push(plural(s.exercises, 'question'));
      } else parts.push('nothing made yet');
    }
    line = parts.join(' · ');
  }
  return s.course ? `${line} · ${s.course.name}` : line;
}

/** What a scan is called in a list when the student gave it no title. */
export function scanTitle(s: { title: string | null; mode?: string }): string {
  return s.title || (s.mode === 'problem' ? 'A problem' : 'Untitled scan');
}

/** "28 Nov", in the phone's own locale. */
export function shortDate(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

export type Destination =
  | { screen: 'deck'; sourceId: string }
  | { screen: 'check'; sourceId: string }
  | { screen: 'problem'; sourceId: string };

/**
 * Where a tap on a scan goes. A scan with something in it, or still being
 * made into cards, opens its deck. One whose pages are still being read, or
 * whose reading failed, opens the check screen, which can wait for it or try
 * again — the website sent those to a deck with a "Make cards" button that
 * could only fail. A photographed problem opens its solution screen, which
 * also waits for one still being solved or offers to try a failed one again.
 */
export function destination(s: Pick<SourceSummary, 'id' | 'mode' | 'status' | 'cards' | 'exercises'>): Destination {
  if (s.mode === 'problem') return { screen: 'problem', sourceId: s.id };
  if (s.cards || s.exercises || s.status === 'generating' || s.status === 'ready')
    return { screen: 'deck', sourceId: s.id };
  return { screen: 'check', sourceId: s.id };
}

export type DeckView =
  | { phase: 'making' }
  | { phase: 'failed'; reason: string }
  | { phase: 'empty' }
  | { phase: 'ready'; made: number; dropped: number };

const FAILED = 'Something went wrong on our side. Your pages are safe; try again.';

/** The deck screen's state, from one GET /deck. */
export function deckView(deck: Deck): DeckView {
  const gen = deck.generation;
  const items = deck.cards.length + (deck.exercises?.length ?? 0);
  if (!items && gen?.stalled) return { phase: 'failed', reason: STALLED_MAKING };
  const working = deck.source.status === 'generating' || gen?.status === 'queued' || gen?.status === 'running';
  if (working && !items) return { phase: 'making' };
  if (!items && gen?.status === 'failed') return { phase: 'failed', reason: gen.error || FAILED };
  if (!items) return { phase: 'empty' };
  return { phase: 'ready', made: items, dropped: gen?.items_rejected ?? 0 };
}

/** One dropped item, as the student reads it. */
export function droppedLine(r: { quote?: string; detail?: string; reason?: string }): string {
  const why = r.detail || r.reason || 'Not found on the page';
  return r.quote ? `“${r.quote}” — ${why}` : why;
}
