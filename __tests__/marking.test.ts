import type { AttemptResult } from '@/api/student';
import { answerToShow, criterionLine, pendingNote, totals, verdict } from '@/practice/marking';

const r = (over: Partial<AttemptResult> = {}): AttemptResult => ({
  attempt_id: 'a1',
  exercise_id: 'e1',
  score: 1,
  correct: true,
  graded_by: 'code',
  feedback: 'Correct.',
  criteria: [],
  pending: false,
  correct_answer: '42',
  explanation: null,
  ...over,
});

describe('the verdict on an answer', () => {
  it('counts points on a short answer', () => {
    const c = [
      { point: 'a', met: true },
      { point: 'b', met: false },
      { point: 'c', met: true },
    ];
    expect(verdict(r({ score: 2 / 3, correct: false, criteria: c }))).toEqual({ tone: 'warning', label: '2 of 3 points' });
  });
  it('says right and wrong in words, not only colour', () => {
    expect(verdict(r()).label).toBe('Correct');
    expect(verdict(r({ score: 0, correct: false }))).toEqual({ tone: 'danger', label: 'Not quite' });
  });
  it('never calls a saved, unmarked answer wrong', () => {
    expect(verdict(r({ score: null, correct: null, pending: true }))).toEqual({ tone: 'info', label: 'Saved, not marked yet' });
  });
});

it('tells a student who hit the marking limit where the answer went (the website only showed a grey note)', () => {
  const note = pendingNote({ feedback: 'Marking limit reached. Your answer is saved and can be marked after midnight UTC.', limit_reached: true });
  expect(note).toContain('after midnight UTC');
  expect(note).toContain('Home, under "Answers to mark"');
});

describe('showing the right answer', () => {
  it('shows it after a wrong numeric answer', () => {
    expect(answerToShow('numeric', r({ score: 0, correct: false }))).toBe('42');
  });
  it('does not repeat it when the student was right', () => {
    expect(answerToShow('numeric', r())).toBeNull();
  });
  it('marks the option instead, for multiple choice', () => {
    expect(answerToShow('mcq', r({ score: 0, correct: false }))).toBeNull();
  });
  it('has nothing to show for an answer not marked yet', () => {
    expect(answerToShow('short', r({ score: null, correct: null, pending: true, correct_answer: null }))).toBeNull();
  });
});

it('says plainly when a point was claimed but not found in the answer', () => {
  expect(criterionLine({ point: 'Names the derivative', met: false, claimed_without_evidence: true }).text).toBe(
    "Names the derivative — we couldn't find where you said this, so it wasn't counted.",
  );
  expect(criterionLine({ point: 'Names the derivative', met: true, evidence: 'the slope' }).text).toBe(
    'Names the derivative — you wrote “the slope”',
  );
});

it('totals partial marks, and leaves unmarked answers out of the score', () => {
  expect(totals([r(), r({ score: 0.5 }), r({ score: null, pending: true })])).toEqual({ earned: 1.5, marked: 2, pending: 1 });
});
