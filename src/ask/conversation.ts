/**
 * One "Ask about this card" conversation, as plain state. Kept per card and
 * never stored: the server keeps nothing either (D-058). Only the last few
 * turns go back to the server, for context.
 */
import { mathText } from '@/lib/mathText';

export type Citation = { page_no: number | null; quote: string };

export type Turn =
  | { role: 'user'; text: string }
  | { role: 'assistant'; text: string; citation: Citation | null; fromPage: boolean };

/** Matches MAX_HISTORY_TURNS in services/student/ask.py. */
export const MAX_HISTORY_TURNS = 6;
/** Matches MAX_QUESTION_CHARS. */
export const MAX_QUESTION_CHARS = 500;

export function historyForRequest(turns: Turn[]): { role: 'user' | 'assistant'; text: string }[] {
  return turns.slice(-MAX_HISTORY_TURNS).map((t) => ({ role: t.role, text: t.text }));
}

/** Empty, or too long, is refused here, before anything is spent. */
export function questionError(raw: string): string | null {
  const q = raw.trim();
  if (!q) return 'Type a question first.';
  if (q.length > MAX_QUESTION_CHARS) return `Keep the question under ${MAX_QUESTION_CHARS} characters.`;
  return null;
}

/** '↳ p.12, "differentiate each factor in turn"' — the citation line under an answer. */
export function citationLine(c: Citation): string {
  return `↳ ${c.page_no ? `p.${c.page_no}, ` : ''}“${mathText(c.quote)}”`;
}
