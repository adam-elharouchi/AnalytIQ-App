/** The problem screen against a fake API: the answer shown is the engine's. */
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import type { Solution } from '@/api/student';
import Problem from '@/app/problem/[sourceId]';
import { SOLVE_POLL_MS } from '@/solve/view';

const mockStatus = jest.fn();
const mockSolution = jest.fn();
const mockStart = jest.fn();
jest.mock('@/api', () => ({ api: {} }));
jest.mock('@/api/student', () => ({
  studentApi: () => ({
    solveStatus: (...a: unknown[]) => mockStatus(...a),
    solution: (...a: unknown[]) => mockSolution(...a),
    startSolve: (...a: unknown[]) => mockStart(...a),
    source: () => Promise.resolve({ pages: [] }),
    pageImageUrl: () => Promise.resolve(''),
  }),
}));
jest.mock('expo-router', () => ({ router: { push: jest.fn() }, useLocalSearchParams: () => ({ sourceId: 'p1' }) }));

const solution: Solution = {
  id: 'sol1',
  source_id: 'p1',
  problem: '\\frac{d}{dx} x^3',
  steps: [
    { explain: 'Use the power rule', expression: 'diff(x**3, x)', result: '3*x**2', latex: '3 x^{2}', verified: true },
    { explain: 'Read the answer off', expression: null, result: null, latex: null, verified: false },
  ],
  computed_answer: '3*x**2',
  ai_answer: '3x',
  verified: true,
  mismatch: true,
  steps_total: 1,
  steps_verified: 1,
  unverified_reason: null,
  created_at: null,
};
const done = { status: 'done', error: null, solution_id: 'sol1', verified: true, steps_verified: 1, steps_total: 1 };

beforeEach(() => {
  [mockStatus, mockSolution, mockStart].forEach((m) => m.mockReset());
  jest.useRealTimers();
});

it("shows the engine's answer, and the AI's only as the one it corrected", async () => {
  mockStatus.mockResolvedValue(done);
  mockSolution.mockResolvedValue(solution);
  await render(<Problem />);
  expect((await screen.findByTestId('badge')).props.children).toBe('Checked · AI corrected');
  expect(screen.getByText('3 · x²')).toBeTruthy(); // the computed answer
  expect(screen.getByText('= 3 x²')).toBeTruthy(); // step 1, from SymPy's LaTeX
  expect(screen.getByTestId('corrected').props.children).toContain("The AI's own answer was 3x.");
  expect(screen.getByText('Nothing to compute in this step.')).toBeTruthy();
});

it('keeps checking while it solves, then shows the solution', async () => {
  jest.useFakeTimers();
  mockStatus.mockResolvedValueOnce({ ...done, status: 'running', solution_id: null }).mockResolvedValue(done);
  mockSolution.mockResolvedValue(solution);
  await render(<Problem />);
  expect(await screen.findByTestId('solving')).toBeTruthy();
  await act(async () => {
    jest.advanceTimersByTime(SOLVE_POLL_MS);
  });
  expect(await screen.findByTestId('solution')).toBeTruthy();
});

it('tries a failed solve again from here', async () => {
  mockStatus.mockResolvedValue({ ...done, status: 'failed', error: 'The photo is too blurry to read.', solution_id: null });
  mockStart.mockResolvedValue({ job_id: 'j2' });
  await render(<Problem />);
  expect(await screen.findByText('The photo is too blurry to read.')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('solve-again'));
  expect(mockStart).toHaveBeenCalledWith('p1');
  expect(await screen.findByTestId('solving')).toBeTruthy();
});

it('warns when a step could not be checked, and says which', async () => {
  mockStatus.mockResolvedValue(done);
  mockSolution.mockResolvedValue({
    ...solution,
    verified: false,
    mismatch: false,
    unverified_reason: 'step 1: the expression could not be parsed',
    steps: [{ ...solution.steps[0], verified: false, result: null, latex: null, reason: 'the expression could not be parsed' }],
  });
  await render(<Problem />);
  expect((await screen.findByTestId('badge')).props.children).toBe('Not fully checked');
  expect(screen.getByText('Not checked — the expression could not be parsed')).toBeTruthy();
  expect(screen.queryByTestId('corrected')).toBeNull();
});
