/**
 * What the reading and card-making screens show, from the API's status
 * responses. Same rules as the PWA's check page (static/js/student-check.js).
 */
export type SourceStatus = {
  source_status: string;
  pages_total: number;
  pages_extracted: number;
  /** `stalled`: queued so long it never reached a worker (older servers omit it). */
  job: { status: string; error: string | null; stalled?: boolean } | null;
};

/**
 * Said when a job never reached a worker. The server's retry writes such a
 * job off and starts a new one (D-060 there), so Try again is the fix. Four
 * production scans sat at "Reading…" for good after the queue outage,
 * because nothing told the app (D-067).
 */
export const STALLED_READING = "Reading never started — it got stuck on our side. Your pages are safe; try again.";
export const STALLED_MAKING = "Making cards never started — it got stuck on our side. Your pages are safe; try again.";

export type ReadingView =
  | { phase: 'reading'; done: number; total: number }
  | { phase: 'failed'; reason: string }
  | { phase: 'read' };

export function readingView(s: SourceStatus): ReadingView {
  if (s.job?.stalled) return { phase: 'failed', reason: STALLED_READING };
  if (s.source_status === 'failed' || s.job?.status === 'failed') {
    return {
      phase: 'failed',
      reason: s.job?.error || 'Something went wrong while reading these pages. They are safe; try again.',
    };
  }
  if (s.source_status === 'ready' || (s.pages_total > 0 && s.pages_extracted >= s.pages_total)) {
    return { phase: 'read' };
  }
  return { phase: 'reading', done: s.pages_extracted, total: s.pages_total };
}

export type Generation = { status: string; items_generated: number | null; error: string | null; stalled?: boolean } | null;

export type MakingView =
  | { phase: 'making' }
  | { phase: 'failed'; reason: string }
  | { phase: 'made'; cards: number };

/**
 * How many polls a finished job that says it made cards may show none before
 * the screen gives up. One is enough against the server's own read order
 * (D-062 there); this covers an older server, or a replica a moment behind.
 */
export const LATE_CARD_POLLS = 3;

/**
 * `cardsNow` is the deck's card count. A finished job with zero cards is a
 * failure the student should see, not a silent empty deck — unless the job
 * says it made some, in which case they are on their way: keep waiting for
 * up to LATE_CARD_POLLS polls. `emptyPolls` is how many polls already saw
 * the job done with no cards.
 */
export function makingView(gen: Generation, cardsNow: number, emptyPolls = LATE_CARD_POLLS): MakingView {
  if (gen?.stalled) return { phase: 'failed', reason: STALLED_MAKING };
  if (!gen || gen.status === 'queued' || gen.status === 'running') return { phase: 'making' };
  if (gen.status === 'failed') {
    return { phase: 'failed', reason: gen.error || "Couldn't make cards from these pages. Try again." };
  }
  if (cardsNow === 0) {
    if ((gen.items_generated ?? 0) > 0 && emptyPolls < LATE_CARD_POLLS) return { phase: 'making' };
    return {
      phase: 'failed',
      reason: "No cards came out of these pages — they may have too little text. Check the text and try again.",
    };
  }
  return { phase: 'made', cards: cardsNow };
}
