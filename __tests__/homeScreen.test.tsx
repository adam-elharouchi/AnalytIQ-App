/** Home's recent scans: a tap opens the right screen, and the box beside each shows something. */
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import type { Home, RecentSource } from '@/api/student';
import HomeScreen from '@/app/(tabs)/index';

const mockHome = jest.fn();
const mockThumbnail = jest.fn();
const mockPush = jest.fn();
jest.mock('@/api', () => ({ api: {} }));
jest.mock('@/api/student', () => ({
  studentApi: () => ({
    home: () => mockHome(),
    unmarkedAttempts: async () => ({ attempts: [] }),
    thumbnail: (id: string) => mockThumbnail(id),
  }),
}));
jest.mock('expo-router/js-tabs', () => ({ useBottomTabBarHeight: () => 0 }));
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual('react');
  return {
    router: { push: (...a: unknown[]) => mockPush(...a) },
    useIsFocused: () => true,
    useFocusEffect: (f: () => void) => useEffect(f, [f]),
  };
});
jest.mock('lucide-react-native', () => {
  const { View } = jest.requireActual('react-native');
  const Icon = (p: { testID?: string }) => <View testID={p.testID} />;
  return { ChevronRight: Icon, FileText: Icon, Flame: Icon };
});
jest.mock('expo-image', () => {
  const { View } = jest.requireActual('react-native');
  return { Image: (p: object) => <View {...p} /> };
});

const scan = (over: Partial<RecentSource>): RecentSource => ({
  id: 's1', title: 'Lecture 4', status: 'ready', page_count: 2, mode: 'page', kind: 'photos', cards: 8, exercises: 3, thumb_page_id: 'p1', ...over,
});
const home = (...recent_sources: RecentSource[]): Home => ({ due_today: 0, reviewed_today: 0, daily_goal: 20, streak_days: 0, recent_sources });

beforeEach(() => {
  [mockHome, mockThumbnail, mockPush].forEach((m) => m.mockReset());
  mockThumbnail.mockImplementation(async (id: string) => ({ uri: `https://api.test/${id}`, headers: { Authorization: 'Bearer a' } }));
});

it.each([
  ['a finished scan', scan({}), '/deck/[sourceId]'],
  ['a scan still being read', scan({ status: 'extracting', cards: 0, exercises: 0 }), '/check/[sourceId]'],
  ['a photographed problem', scan({ mode: 'problem', cards: 0, exercises: 0 }), '/problem/[sourceId]'],
])('opens %s where it belongs', async (_what, s, pathname) => {
  mockHome.mockResolvedValue(home(s));
  await render(<HomeScreen />);
  await fireEvent.press(await screen.findByTestId('recent-s1'));
  expect(mockPush).toHaveBeenCalledWith({ pathname, params: { sourceId: 's1' } });
});

it('opens Decks when an older server does not say what the scan is', async () => {
  mockHome.mockResolvedValue(home({ id: 's1', title: 'Old', status: 'ready', page_count: 1 }));
  await render(<HomeScreen />);
  await fireEvent.press(await screen.findByTestId('recent-s1'));
  expect(mockPush).toHaveBeenCalledWith('/decks');
});

it("shows the first page, kept on the phone under the page's id", async () => {
  mockHome.mockResolvedValue(home(scan({})));
  await render(<HomeScreen />);
  const image = await screen.findByTestId('thumb-image', { includeHiddenElements: true });
  expect(image.props.source).toEqual({ uri: 'https://api.test/p1', headers: { Authorization: 'Bearer a' }, cacheKey: 'thumb-p1' });
});

it('shows a page icon for a PDF, and never asks for its picture', async () => {
  mockHome.mockResolvedValue(home(scan({ kind: 'pdf', thumb_page_id: null })));
  await render(<HomeScreen />);
  expect(await screen.findByTestId('thumb-icon', { includeHiddenElements: true })).toBeTruthy();
  expect(mockThumbnail).not.toHaveBeenCalled();
});

it('shows the icon, not an empty box, when the picture will not load', async () => {
  mockHome.mockResolvedValue(home(scan({})));
  await render(<HomeScreen />);
  await fireEvent(await screen.findByTestId('thumb-image', { includeHiddenElements: true }), 'error');
  expect(await screen.findByTestId('thumb-icon', { includeHiddenElements: true })).toBeTruthy();
});

it('tries a picture again when Home reloads, so one bad moment does not hide it for good', async () => {
  jest.useFakeTimers();
  try {
    // A scan still being read makes Home check again by itself.
    mockHome.mockImplementation(async () => home(scan({ status: 'extracting' })));
    await render(<HomeScreen />);
    await fireEvent(await screen.findByTestId('thumb-image', { includeHiddenElements: true }), 'error');
    expect(await screen.findByTestId('thumb-icon', { includeHiddenElements: true })).toBeTruthy();
    await act(async () => void (await jest.advanceTimersByTimeAsync(5000)));
    expect(await screen.findByTestId('thumb-image', { includeHiddenElements: true })).toBeTruthy();
  } finally {
    jest.useRealTimers();
  }
});
