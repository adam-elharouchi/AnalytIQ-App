/**
 * The deck screen against a fake API: what the student changes is what the
 * server is asked to change, and nothing else.
 */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';

import type { Deck } from '@/api/student';
import DeckScreen, { DECK_POLL_MS } from '@/app/deck/[sourceId]';

const mockDeck = jest.fn();
const mockUpdate = jest.fn();
const mockDelete = jest.fn();
const mockGenerate = jest.fn();
jest.mock('@/api', () => ({ api: {} }));
jest.mock('@/offline/cache', () => ({ offlineCache: { load: async () => null, save: async () => undefined } }));
jest.mock('@/api/student', () => ({
  studentApi: () => ({
    deck: (...a: unknown[]) => mockDeck(...a),
    updateCard: (...a: unknown[]) => mockUpdate(...a),
    deleteCard: (...a: unknown[]) => mockDelete(...a),
    generate: (...a: unknown[]) => mockGenerate(...a),
  }),
}));
jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
  Stack: { Screen: () => null },
  useLocalSearchParams: () => ({ sourceId: 's1' }),
}));

const card = { id: 'c1', type: 'basic', front: "What is $f'(x)$?", back: 'The derivative', source_quote: 'q', status: 'active', user_edited: false, page_no: 2 };
const ready: Deck = {
  source: { id: 's1', title: 'Lecture 4', status: 'ready', page_count: 2 },
  cards: [card],
  exercises: [],
  generation: { status: 'done', items_generated: 1, items_rejected: 0, error: null },
};

beforeEach(() => {
  [mockDeck, mockUpdate, mockDelete, mockGenerate].forEach((m) => m.mockReset());
  jest.useRealTimers();
});

it('shows the maths as maths', async () => {
  mockDeck.mockResolvedValue(ready);
  await render(<DeckScreen />);
  expect(await screen.findByText('What is f′⁠(x)?')).toBeTruthy();
});

it('sends only the side the student changed, and shows the saved card', async () => {
  mockDeck.mockResolvedValue(ready);
  mockUpdate.mockResolvedValue({ ...card, back: 'The slope', user_edited: true });
  await render(<DeckScreen />);
  await fireEvent.press(await screen.findByTestId('edit-card'));
  await fireEvent.changeText(screen.getByTestId('edit-back'), 'The slope');
  await fireEvent.press(screen.getByTestId('save-card'));
  expect(mockUpdate).toHaveBeenCalledWith('c1', { back: 'The slope' });
  expect(await screen.findByText('The slope')).toBeTruthy();
  expect(screen.getByText('Edited')).toBeTruthy();
});

it('refuses an empty side without asking the server', async () => {
  mockDeck.mockResolvedValue(ready);
  await render(<DeckScreen />);
  await fireEvent.press(await screen.findByTestId('edit-card'));
  await fireEvent.changeText(screen.getByTestId('edit-front'), '   ');
  await fireEvent.press(screen.getByTestId('save-card'));
  expect(screen.getByText('A card needs both a front and a back.')).toBeTruthy();
  expect(mockUpdate).not.toHaveBeenCalled();
});

it('sets a card aside and brings it back', async () => {
  mockDeck.mockResolvedValue(ready);
  mockUpdate.mockResolvedValueOnce({ ...card, status: 'suspended' }).mockResolvedValueOnce({ ...card, status: 'active' });
  await render(<DeckScreen />);
  await fireEvent.press(await screen.findByTestId('suspend-card'));
  expect(mockUpdate).toHaveBeenLastCalledWith('c1', { status: 'suspended' });
  expect(await screen.findByText('Bring back')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('suspend-card'));
  expect(mockUpdate).toHaveBeenLastCalledWith('c1', { status: 'active' });
});

it('deletes a card only after the student confirms', async () => {
  mockDeck.mockResolvedValue(ready);
  mockDelete.mockResolvedValue({ success: true });
  const alert = jest.spyOn(Alert, 'alert');
  await render(<DeckScreen />);
  await fireEvent.press(await screen.findByTestId('delete-card'));
  expect(mockDelete).not.toHaveBeenCalled();
  const buttons = alert.mock.calls[0][2]!;
  await act(async () => buttons.find((b) => b.text === 'Delete')!.onPress!());
  expect(mockDelete).toHaveBeenCalledWith('c1');
  await waitFor(() => expect(screen.queryByTestId('card-c1')).toBeNull());
});

it('keeps checking while cards are being written, then shows them', async () => {
  jest.useFakeTimers();
  mockDeck
    .mockResolvedValueOnce({ ...ready, source: { ...ready.source, status: 'generating' }, cards: [], generation: null })
    .mockResolvedValue(ready);
  await render(<DeckScreen />);
  expect(await screen.findByText('Writing your cards')).toBeTruthy();
  await act(async () => {
    jest.advanceTimersByTime(DECK_POLL_MS);
  });
  expect(await screen.findByTestId('card-c1')).toBeTruthy();
});
