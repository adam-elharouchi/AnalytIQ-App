import { act, renderHook } from '@testing-library/react-native';

import { ApiError } from '@/api/client';
import { useUnmarked } from '@/practice/useUnmarked';

const attempts = [{ id: 't1', answer: 'the slope', created_at: null, prompt: 'What is a derivative?' }];

it("shows the daily limit's own sentence when marking is refused", async () => {
  const calls = {
    unmarkedAttempts: jest.fn().mockResolvedValue({ attempts }),
    markAttempt: jest.fn().mockRejectedValue(new ApiError("That's your 40 markings for today.", 429, 'grading')),
  };
  const { result } = await renderHook(() => useUnmarked(calls));
  await act(() => result.current.load());
  await act(() => result.current.mark('t1'));
  expect(result.current.outcomes.t1).toEqual({ kind: 'error', message: "That's your 40 markings for today." });
});

it('shows the mark once it comes back', async () => {
  const calls = {
    unmarkedAttempts: jest.fn().mockResolvedValue({ attempts }),
    markAttempt: jest.fn().mockResolvedValue({
      attempt_id: 't1', score: 0.5, correct: false, graded_by: 'ai', feedback: 'Half there.', explanation: null,
      criteria: [{ point: 'a', met: true }, { point: 'b', met: false }],
    }),
  };
  const { result } = await renderHook(() => useUnmarked(calls));
  await act(() => result.current.mark('t1'));
  expect(result.current.outcomes.t1).toEqual({ kind: 'marked', label: '1 of 2 points', feedback: 'Half there.' });
});
