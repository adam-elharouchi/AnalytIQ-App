import type { Deck, SourceSummary } from '@/api/student';
import { anyInProgress, deckView, destination, droppedLine, LIVE_FOR_MS, summary } from '@/decks/view';

const src = (over: Partial<SourceSummary> = {}): SourceSummary => ({
  id: 's1',
  title: 'Lecture 4',
  mode: 'page',
  kind: 'photos',
  status: 'ready',
  page_count: 3,
  course: null,
  created_at: '2026-11-28T10:00:00Z',
  cards: 0,
  exercises: 0,
  solutions: 0,
  ...over,
});

const deck = (over: Partial<Deck> = {}): Deck => ({
  source: { id: 's1', title: 'Lecture 4', status: 'ready', page_count: 3 },
  cards: [],
  exercises: [],
  generation: null,
  ...over,
});

describe('where a scan in the list opens', () => {
  it('opens the deck of a scan that has cards', () => {
    expect(destination(src({ cards: 4 }))).toEqual({ screen: 'deck', sourceId: 's1' });
  });
  it('opens the deck while cards are being made, so the student can watch', () => {
    expect(destination(src({ status: 'generating' }))).toEqual({ screen: 'deck', sourceId: 's1' });
  });
  it('opens the check screen while pages are still being read, not a deck whose "Make cards" would fail (the website bug)', () => {
    expect(destination(src({ status: 'extracting' }))).toEqual({ screen: 'check', sourceId: 's1' });
  });
  it('opens the check screen when reading failed, where it can be tried again', () => {
    expect(destination(src({ status: 'failed' }))).toEqual({ screen: 'check', sourceId: 's1' });
  });
  it('opens a photographed problem on its own solution screen (the website lost which problem it was)', () => {
    expect(destination(src({ mode: 'problem', solutions: 1 }))).toEqual({ screen: 'problem', sourceId: 's1' });
  });
});

describe('the line under a scan', () => {
  it('says what a ready scan produced', () => {
    expect(summary(src({ cards: 12, exercises: 1 }))).toBe('3 pages · 12 cards · 1 question');
  });
  it('says when a ready scan produced nothing, the case a student most needs to see', () => {
    expect(summary(src())).toBe('3 pages · nothing made yet');
  });
  it('counts solutions for a problem, and names the course', () => {
    expect(summary(src({ mode: 'problem', solutions: 0, course: { id: 'c', name: 'Calc I' } }))).toBe('No solution yet · Calc I');
  });
  it('keeps checking only while something is still being worked on', () => {
    const now = Date.parse('2026-11-28T10:05:00Z');
    expect(anyInProgress([src(), src({ status: 'generating' })], now)).toBe(true);
    expect(anyInProgress([src(), src({ status: 'failed' })], now)).toBe(false);
  });
  it('keeps checking an old scan retried just now (it read "Making cards…" after the cards were made)', () => {
    const now = Date.parse('2026-11-29T03:55:00Z');
    const retried = src({ status: 'generating', created_at: '2026-11-27T22:41:00Z', updated_at: '2026-11-29T03:54:00Z' });
    expect(anyInProgress([retried], now)).toBe(true);
  });
  it('stops checking on a scan stuck for longer than any real one takes (the four left by the outage)', () => {
    const now = Date.parse('2026-11-28T10:00:00Z') + LIVE_FOR_MS + 1;
    expect(anyInProgress([src({ status: 'extracting' })], now)).toBe(false);
  });
});

describe('what the deck screen shows', () => {
  it('waits while the cards are being written', () => {
    expect(deckView(deck({ source: { ...deck().source, status: 'generating' } })).phase).toBe('making');
    expect(deckView(deck({ generation: { status: 'running', items_generated: null, error: null } })).phase).toBe('making');
  });
  it("shows the job's reason when it failed and nothing was made", () => {
    const d = deck({ generation: { status: 'failed', items_generated: 0, error: 'The page was blank.' } });
    expect(deckView(d)).toEqual({ phase: 'failed', reason: 'The page was blank.' });
  });
  it('offers Try again on the deck when card-making never started, instead of "Writing your cards" for good', () => {
    const d = deck({ source: { ...deck().source, status: 'generating' }, generation: { status: 'queued', items_generated: null, error: null, stalled: true } });
    expect(deckView(d).phase).toBe('failed');
  });
  it('offers to make cards from read pages with nothing made yet', () => {
    expect(deckView(deck()).phase).toBe('empty');
  });
  it('counts what was made and what was dropped as untraceable', () => {
    const d = deck({
      cards: [{ id: 'c1', type: 'basic', front: 'F', back: 'B', page_no: 1 }],
      exercises: [{ id: 'e1', type: 'mcq', prompt: 'P', options: ['a'], source_quote: null, status: 'active', page_no: 1 }],
      generation: { status: 'done', items_generated: 2, items_rejected: 3, error: null },
    });
    expect(deckView(d)).toEqual({ phase: 'ready', made: 2, dropped: 3 });
  });
  it('says why an item was dropped, quoting it', () => {
    expect(droppedLine({ quote: 'x = 2', reason: 'quote_not_found', detail: 'Not on page 1' })).toBe('“x = 2” — Not on page 1');
    expect(droppedLine({})).toBe('Not found on the page');
  });
});
