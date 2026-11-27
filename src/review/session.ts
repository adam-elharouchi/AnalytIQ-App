/**
 * One review session, as plain state — no React, so it can be tested
 * directly. Rules from the PWA (static/js/student-review.js):
 *  - "Again" means not learned yet: the card comes back later this session;
 *  - the session counts cards reviewed, not distinct cards;
 *  - progress is reviewed / starting total.
 */
import type { Rating, ReviewCard } from '@/api/student';

export type SessionState = {
  queue: ReviewCard[];
  index: number;
  reviewed: number;
  total: number;
};

export function startSession(cards: ReviewCard[]): SessionState {
  return { queue: [...cards], index: 0, reviewed: 0, total: cards.length };
}

export function current(s: SessionState): ReviewCard | null {
  return s.index < s.queue.length ? s.queue[s.index] : null;
}

export function afterRating(s: SessionState, rating: Rating): SessionState {
  const card = current(s);
  if (!card) return s;
  const queue = rating === 1 ? [...s.queue, card] : s.queue;
  return { ...s, queue, index: s.index + 1, reviewed: s.reviewed + 1 };
}

/** A card the server says no longer exists: leave it out, count nothing. */
export function skipCurrent(s: SessionState): SessionState {
  return current(s) ? { ...s, index: s.index + 1, total: Math.max(0, s.total - 1) } : s;
}

export function progress(s: SessionState): number {
  if (!s.total) return 0;
  return Math.min(1, s.reviewed / s.total);
}

/** The cards still to come, for saving to the phone between sessions. */
export function remaining(s: SessionState): ReviewCard[] {
  const seen = new Set<string>();
  return s.queue.slice(s.index).filter((c) => (seen.has(c.id) ? false : (seen.add(c.id), true)));
}

/** 5m, 3h, 2d, 4mo, 1.2y — what the rating buttons show. */
export function humanInterval(minutes: number | undefined | null): string {
  if (minutes == null || !Number.isFinite(minutes)) return '';
  if (minutes < 60) return `${Math.max(1, Math.round(minutes))}m`;
  if (minutes < 60 * 24) return `${Math.round(minutes / 60)}h`;
  const days = Math.round(minutes / (60 * 24));
  if (days < 30) return `${days}d`;
  if (days < 365) return `${Math.round(days / 30)}mo`;
  return `${(days / 365).toFixed(1)}y`;
}

/** "lecture_04 · p.12", or just "p.12" when the server sends no title. */
export function cardTitle(card: ReviewCard): string {
  const page = card.page_no ? `p.${card.page_no}` : null;
  const title = card.source_title?.trim();
  return [title, page].filter(Boolean).join(' · ') || 'card';
}
