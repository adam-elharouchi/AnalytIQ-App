/**
 * What the Solve screens show, as plain functions. The rule behind all of
 * it: the answer shown is the one SymPy computed, never the model's claim.
 * The model's answer appears only to say it was wrong.
 */
import type { Solution, SolutionStep, SolveStatus } from '@/api/student';
import { latexToText, mathText } from '@/lib/mathText';

/** The website polls every 1.5 s, 80 times (about two minutes). */
export const SOLVE_POLL_MS = 1500;
export const SOLVE_MAX_POLLS = 80;

export type SolveView =
  | { phase: 'solving' }
  | { phase: 'slow' }
  | { phase: 'solved'; solutionId: string }
  | { phase: 'failed'; reason: string }
  | { phase: 'not_started' };

const FAILED = 'Something went wrong on our side. Your photo is safe; try again.';
const STALLED = 'Solving never started — it got stuck on our side. Your photo is safe; try again.';

/** The problem screen's state, from one status poll. */
export function solveView(s: SolveStatus, polls: number): SolveView {
  if (s.status === 'done' && s.solution_id) return { phase: 'solved', solutionId: s.solution_id };
  if (s.status === 'failed') return { phase: 'failed', reason: s.error || FAILED };
  if (s.stalled) return { phase: 'failed', reason: STALLED };
  // A solve that never started (the hand-off failed, or an old row): offer it.
  if (s.status === 'none') return s.solution_id ? { phase: 'solved', solutionId: s.solution_id } : { phase: 'not_started' };
  // 'done' with no solution yet is the same race as D-062: keep waiting.
  return polls >= SOLVE_MAX_POLLS ? { phase: 'slow' } : { phase: 'solving' };
}

export type Badge = { tone: 'success' | 'warning'; label: string; detail: string };

/** The line at the top of a solution: how much of it was actually checked. */
export function badge(s: Pick<Solution, 'verified' | 'mismatch' | 'steps_total' | 'steps_verified'>): Badge {
  const counted = s.steps_total
    ? `${s.steps_verified} of ${s.steps_total} step${s.steps_total === 1 ? '' : 's'} computed`
    : 'No step could be computed';
  if (!s.verified) return { tone: 'warning', label: 'Not fully checked', detail: counted };
  if (s.mismatch) return { tone: 'success', label: 'Checked · AI corrected', detail: counted };
  return { tone: 'success', label: 'Every step checked', detail: counted };
}

/**
 * SymPy's plain-text form, readable: `2*x**3` is `2·x³`, `sqrt(x)` is `√(x)`.
 * Used for the step's expression, the computed answer, and a result with no LaTeX.
 */
export function prettyExpr(expr: string): string {
  const latexish = expr
    .replace(/\*\*\(([^()]*)\)/g, '^{$1}')
    .replace(/\*\*/g, '^')
    .replace(/\*/g, ' \\cdot ')
    .replace(/sqrt\(/g, '√(');
  return latexToText(latexish);
}

/** The result of a checked step, preferring SymPy's own LaTeX. */
export function stepResult(step: SolutionStep): string | null {
  if (!step.verified) return null;
  if (step.latex) return latexToText(step.latex);
  return step.result ? prettyExpr(step.result) : null;
}

/**
 * The problem as stored is the model's LaTeX, usually without `$` around it.
 * Delimited maths goes through mathText; bare LaTeX through the converter;
 * plain words are left alone, so "it's" does not become "it′s".
 */
export function problemText(p: string | null): string {
  if (!p) return '';
  if (/\$|\\\(|\\\[/.test(p)) return mathText(p);
  if (/\\[A-Za-z]|[\^_{}]/.test(p)) return latexToText(p);
  return p;
}
