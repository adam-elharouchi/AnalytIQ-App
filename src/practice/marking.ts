/**
 * What the practice screen says about a marked answer. The marking itself is
 * the server's: multiple choice and numbers are decided in code, and a short
 * answer earns a point only where the student's own words show it (phase
 * 4c). This only turns the result into words.
 */
import type { AttemptResult, Criterion } from '@/api/student';

export type Tone = 'success' | 'warning' | 'danger' | 'info';

/** The line at the top of a marked answer. Words first; colour only supports them. */
export function verdict(r: Pick<AttemptResult, 'score' | 'correct' | 'pending' | 'criteria'>): { tone: Tone; label: string } {
  if (r.pending || r.score === null) return { tone: 'info', label: 'Saved, not marked yet' };
  const points = r.criteria.length ? `${r.criteria.filter((c) => c.met).length} of ${r.criteria.length} points` : null;
  if (r.score >= 1) return { tone: 'success', label: points ?? 'Correct' };
  if (r.score > 0) return { tone: 'warning', label: points ?? 'Partly right' };
  return { tone: 'danger', label: points ?? 'Not quite' };
}

/**
 * Why an answer was saved unmarked, and where it went. The website showed
 * only the server's sentence in a small grey note; a student who hit the
 * daily limit had no idea the answer would come back.
 */
export function pendingNote(r: Pick<AttemptResult, 'feedback' | 'limit_reached'>): string {
  const why = r.feedback?.trim() || 'We could not mark this just now. Your answer is saved.';
  return `${why} It's waiting on Home, under "Answers to mark".`;
}

/**
 * The right answer, once the student has answered and was not fully right.
 * Multiple choice shows it by marking the right option instead; a pending
 * answer has no answer to show yet (the server withholds it).
 */
export function answerToShow(type: string, r: Pick<AttemptResult, 'pending' | 'correct' | 'score' | 'correct_answer'>): string | null {
  if (r.pending || type === 'mcq' || !r.correct_answer) return null;
  if (r.correct === true || (r.score ?? 0) >= 1) return null;
  return r.correct_answer;
}

/** One rubric point, as the student reads it. */
export function criterionLine(c: Criterion): { met: boolean; text: string } {
  if (c.met && c.evidence) return { met: true, text: `${c.point} — you wrote “${c.evidence}”` };
  if (c.met) return { met: true, text: c.point };
  if (c.claimed_without_evidence)
    return { met: false, text: `${c.point} — we couldn't find where you said this, so it wasn't counted.` };
  return { met: false, text: c.note ? `${c.point} — ${c.note}` : c.point };
}

/** True when there is something to send. */
export const hasAnswer = (answer: string) => answer.trim().length > 0;

/** The end of a quiz: partial marks count, answers waiting to be marked do not. */
export function totals(results: Pick<AttemptResult, 'score' | 'pending'>[]) {
  const marked = results.filter((r) => !r.pending && r.score !== null);
  const earned = Math.round(marked.reduce((sum, r) => sum + (r.score ?? 0), 0) * 10) / 10;
  return { earned, marked: marked.length, pending: results.length - marked.length };
}
