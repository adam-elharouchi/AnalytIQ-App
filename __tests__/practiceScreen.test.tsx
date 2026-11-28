/** The practice screen against a fake API. */
import { fireEvent, render, screen } from '@testing-library/react-native';

import { ApiError } from '@/api/client';
import type { AttemptResult, PracticeExercise } from '@/api/student';
import Practice from '@/app/practice/[sourceId]';

const mockPractice = jest.fn();
const mockAttempt = jest.fn();
jest.mock('@/api', () => ({ api: {} }));
jest.mock('@/api/student', () => ({
  studentApi: () => ({
    practice: (...a: unknown[]) => mockPractice(...a),
    attempt: (...a: unknown[]) => mockAttempt(...a),
  }),
}));
jest.mock('expo-router', () => ({ router: { back: jest.fn(), push: jest.fn() }, useLocalSearchParams: () => ({ sourceId: 's1' }) }));

const mcq: PracticeExercise = { id: 'e1', type: 'mcq', prompt: 'Which is a derivative of $x^2$?', options: ['x', '2x', 'x²'], source_quote: 'q', page_no: 1, page_id: 'p1' };
const numeric: PracticeExercise = { id: 'e2', type: 'numeric', prompt: '2 + 2?', options: null, source_quote: null, page_no: 2, page_id: 'p2' };
const result = (over: Partial<AttemptResult>): AttemptResult => ({
  attempt_id: 'a', exercise_id: 'e', score: 1, correct: true, graded_by: 'code', feedback: 'Correct.',
  criteria: [], pending: false, correct_answer: null, explanation: null, ...over,
});

beforeEach(() => {
  mockPractice.mockReset();
  mockAttempt.mockReset();
});

it('asks for an answer before sending anything', async () => {
  mockPractice.mockResolvedValue({ exercises: [numeric] });
  await render(<Practice />);
  await fireEvent.press(await screen.findByTestId('check-answer'));
  expect(screen.getByText('Give an answer first.')).toBeTruthy();
  expect(mockAttempt).not.toHaveBeenCalled();
});

it('sends the option chosen, and after a wrong pick marks the right one', async () => {
  mockPractice.mockResolvedValue({ exercises: [mcq] });
  mockAttempt.mockResolvedValue(result({ score: 0, correct: false, feedback: 'Not quite — the answer is 2x.', correct_answer: '2x' }));
  await render(<Practice />);
  expect(await screen.findByText('Which is a derivative of x²?')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('option-0'));
  await fireEvent.press(screen.getByTestId('check-answer'));
  expect(mockAttempt).toHaveBeenCalledWith('e1', 'x');
  expect(await screen.findByText('Right answer')).toBeTruthy();
  expect(screen.getByText('Your answer')).toBeTruthy();
  expect(screen.getByTestId('verdict').props.children).toBe('Not quite');
});

it('shows the right answer after a wrong number', async () => {
  mockPractice.mockResolvedValue({ exercises: [numeric] });
  mockAttempt.mockResolvedValue(result({ score: 0, correct: false, feedback: 'Not quite.', correct_answer: '4' }));
  await render(<Practice />);
  await fireEvent.changeText(await screen.findByTestId('answer'), ' 5 ');
  await fireEvent.press(screen.getByTestId('check-answer'));
  expect(mockAttempt).toHaveBeenCalledWith('e2', '5');
  expect(await screen.findByTestId('right-answer')).toBeTruthy();
  expect(screen.getByText('4')).toBeTruthy();
});

it('says where an answer saved after the marking limit went, and does not score it', async () => {
  mockPractice.mockResolvedValue({ exercises: [numeric] });
  mockAttempt.mockResolvedValue(
    result({ score: null, correct: null, graded_by: null, pending: true, limit_reached: true, feedback: 'Saved; it can be marked after midnight UTC.' }),
  );
  await render(<Practice />);
  await fireEvent.changeText(await screen.findByTestId('answer'), 'something');
  await fireEvent.press(screen.getByTestId('check-answer'));
  expect((await screen.findByTestId('pending-note')).props.children).toContain('Answers to mark');
  expect(screen.queryByTestId('right-answer')).toBeNull();
  await fireEvent.press(screen.getByTestId('next'));
  expect(screen.getByTestId('score').props.children).toBe('Nothing marked yet');
  expect(screen.getByText(/1 answer is saved to be marked later/)).toBeTruthy();
});

it('keeps the student on the question when sending fails, answer intact', async () => {
  mockPractice.mockResolvedValue({ exercises: [numeric] });
  mockAttempt.mockRejectedValue(new ApiError("You're offline", 0, 'network'));
  await render(<Practice />);
  await fireEvent.changeText(await screen.findByTestId('answer'), '4');
  await fireEvent.press(screen.getByTestId('check-answer'));
  expect(await screen.findByText("You're offline")).toBeTruthy();
  expect(screen.getByTestId('answer').props.value).toBe('4');
  expect(screen.getByTestId('check-answer')).toBeTruthy();
});

it('totals the quiz at the end', async () => {
  mockPractice.mockResolvedValue({ exercises: [numeric, { ...numeric, id: 'e3' }] });
  mockAttempt.mockResolvedValueOnce(result({ score: 1 })).mockResolvedValueOnce(result({ score: 0.5, correct: false }));
  await render(<Practice />);
  for (let i = 0; i < 2; i++) {
    await fireEvent.changeText(await screen.findByTestId('answer'), '4');
    await fireEvent.press(screen.getByTestId('check-answer'));
    await fireEvent.press(await screen.findByTestId('next'));
  }
  expect(screen.getByTestId('score').props.children).toBe('1.5 of 2');
});
