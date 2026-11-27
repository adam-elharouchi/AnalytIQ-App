/**
 * What the reading and card-making screens show, from the API's status
 * responses. Same rules as the PWA's check page (static/js/student-check.js).
 */
export type SourceStatus = {
  source_status: string;
  pages_total: number;
  pages_extracted: number;
  job: { status: string; error: string | null } | null;
};

export type ReadingView =
  | { phase: 'reading'; done: number; total: number }
  | { phase: 'failed'; reason: string }
  | { phase: 'read' };

export function readingView(s: SourceStatus): ReadingView {
  if (s.source_status === 'failed' || s.job?.status === 'failed') {
    return {
      phase: 'failed',
      reason: s.job?.error || 'Something went wrong while reading these pages. Your photos are safe.',
    };
  }
  if (s.source_status === 'ready' || (s.pages_total > 0 && s.pages_extracted >= s.pages_total)) {
    return { phase: 'read' };
  }
  return { phase: 'reading', done: s.pages_extracted, total: s.pages_total };
}

export type Generation = { status: string; items_generated: number | null; error: string | null } | null;

export type MakingView =
  | { phase: 'making' }
  | { phase: 'failed'; reason: string }
  | { phase: 'made'; cards: number };

/**
 * `cardsNow` is the deck's card count. A finished job with zero cards is a
 * failure the student should see, not a silent empty deck.
 */
export function makingView(gen: Generation, cardsNow: number): MakingView {
  if (!gen || gen.status === 'queued' || gen.status === 'running') return { phase: 'making' };
  if (gen.status === 'failed') {
    return { phase: 'failed', reason: gen.error || "Couldn't make cards from these pages. Try again." };
  }
  if (cardsNow === 0) {
    return {
      phase: 'failed',
      reason: "No cards came out of these pages — they may have too little text. Check the text and try again.",
    };
  }
  return { phase: 'made', cards: cardsNow };
}
