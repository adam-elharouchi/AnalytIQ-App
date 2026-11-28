import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { ApiError } from '@/api/client';
import { citationLine, historyForRequest, MAX_HISTORY_TURNS, questionError, type Turn } from '@/ask/conversation';
import { AskCard } from '@/components/AskCard';

const mockAsk = jest.fn();
jest.mock('@/api', () => ({ api: {} }));
// Icons are ESM-only and irrelevant here.
jest.mock('lucide-react-native', () => ({ ArrowUp: () => null }));
jest.mock('@/api/student', () => ({ studentApi: () => ({ ask: (...a: unknown[]) => mockAsk(...a) }) }));

beforeEach(() => mockAsk.mockReset());

describe('the conversation', () => {
  it('sends only the last few turns, as plain role and text', () => {
    const turns: Turn[] = Array.from({ length: 10 }, (_, i) =>
      i % 2 ? { role: 'assistant', text: `a${i}`, citation: null, fromPage: false } : { role: 'user', text: `q${i}` },
    );
    const h = historyForRequest(turns);
    expect(h).toHaveLength(MAX_HISTORY_TURNS);
    expect(h[h.length - 1]).toEqual({ role: 'assistant', text: 'a9' });
    expect(Object.keys(h[0])).toEqual(['role', 'text']);
  });

  it('refuses an empty or overlong question before anything is spent', () => {
    expect(questionError('  ')).toBe('Type a question first.');
    expect(questionError('x'.repeat(501))).toMatch('under 500');
    expect(questionError('Why?')).toBeNull();
  });

  it('writes the citation line from the page number and quote', () => {
    expect(citationLine({ page_no: 12, quote: 'differentiate each factor in turn' })).toBe(
      '↳ p.12, “differentiate each factor in turn”',
    );
  });
});

describe('asking about a card', () => {
  async function askThis(text: string) {
    await render(<AskCard cardId="c-1" pageNo={12} />);
    await fireEvent.changeText(screen.getByTestId('ask-input'), text);
    await fireEvent.press(screen.getByTestId('ask-send'));
  }

  it('shows the answer with the citation the server verified', async () => {
    mockAsk.mockResolvedValue({
      answer: 'Both factors change at once.',
      citation: { page_no: 12, quote: 'differentiate each factor in turn' },
      from_page: true,
      questions_left_today: 29,
    });
    await askThis("Why isn't it f′·g′?");
    await waitFor(() => expect(screen.getByText('Both factors change at once.')).toBeTruthy());
    expect(screen.getByText('↳ p.12, “differentiate each factor in turn”')).toBeTruthy();
    expect(mockAsk).toHaveBeenCalledWith('c-1', "Why isn't it f′·g′?", []);
  });

  it('tells the screen when typing starts and when an answer lands, so it can scroll above the keyboard', async () => {
    mockAsk.mockResolvedValue({ answer: 'Because.', citation: null, from_page: false, questions_left_today: 29 });
    const onActive = jest.fn();
    await render(<AskCard cardId="c-1" pageNo={12} onActive={onActive} />);
    await fireEvent(screen.getByTestId('ask-input'), 'focus');
    expect(onActive).toHaveBeenCalledTimes(1);
    await fireEvent.changeText(screen.getByTestId('ask-input'), 'Why?');
    await fireEvent.press(screen.getByTestId('ask-send'));
    await waitFor(() => expect(screen.getByText('Because.')).toBeTruthy());
    expect(onActive).toHaveBeenCalledTimes(2);
  });

  it('shows maths in the answer and citation as symbols, but sends history back as written', async () => {
    mockAsk.mockResolvedValue({
      answer: "Use $f'(x) \\cdot g(x)$ first.",
      citation: { page_no: 1, quote: "is NOT $f'(x) \\cdot g'(x)$" },
      from_page: true,
      questions_left_today: 29,
    });
    await askThis('Why?');
    await waitFor(() => expect(screen.getByText('Use f′\u2060(x) · g(x) first.')).toBeTruthy());
    expect(screen.getByText('↳ p.1, “is NOT f′\u2060(x) · g′\u2060(x)”')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('ask-input'), 'And then?');
    await fireEvent.press(screen.getByTestId('ask-send'));
    const history = mockAsk.mock.calls[1][2];
    expect(history[1].text).toBe("Use $f'(x) \\cdot g(x)$ first.");
  });

  it('labels an answer the server could not trace to the page', async () => {
    mockAsk.mockResolvedValue({ answer: 'In general…', citation: null, from_page: false, questions_left_today: 29 });
    await askThis('Why?');
    await waitFor(() => expect(screen.getByText('General explanation — not from your page')).toBeTruthy());
  });

  it('gives the question back when asking fails, so nothing typed is lost', async () => {
    mockAsk.mockRejectedValue(new ApiError("That's your 30 questions for today.", 429, "questions"));
    await askThis('Why?');
    await waitFor(() => expect(screen.getByText(/questions for today/)).toBeTruthy());
    expect(screen.getByTestId('ask-input').props.value).toBe('Why?');
    expect(screen.queryByText('Why?', { exact: true })).toBeNull(); // not left in the chat as if sent
  });
});
