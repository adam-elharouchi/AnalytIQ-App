/** "See the page": the photo for a photo, the text and the file for a PDF. */
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import PageScreen from '@/app/page/[id]';

const mockAccess = jest.fn();
const mockUrl = jest.fn();
const mockOpen = jest.fn();
jest.mock('@/api', () => ({ api: {} }));
jest.mock('@/api/student', () => ({
  studentApi: () => ({ pageAccess: (id: string) => mockAccess(id), pageImageUrl: (...a: unknown[]) => mockUrl(...a) }),
}));
jest.mock('expo-router', () => ({ Stack: { Screen: () => null }, useLocalSearchParams: () => ({ id: 'p1', title: 'Lecture 4' }) }));
jest.mock('expo-web-browser', () => ({ openBrowserAsync: (u: string) => mockOpen(u) }));

beforeEach(() => {
  [mockAccess, mockUrl, mockOpen].forEach((m) => m.mockReset());
  mockUrl.mockResolvedValue('https://files.test/x');
});

it("shows a PDF page's text, and opens the file only when asked", async () => {
  mockAccess.mockResolvedValue({ token: 't', kind: 'pdf', page_no: 12, text: 'Net present value' });
  await render(<PageScreen />);
  expect(await screen.findByText('Net present value')).toBeTruthy();
  expect(screen.queryByLabelText('Photo of the page')).toBeNull();
  expect(mockUrl).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByTestId('open-pdf'));
  await waitFor(() => expect(mockOpen).toHaveBeenCalledWith('https://files.test/x'));
});

it.each([
  ['a photo', { token: 't', kind: 'image', page_no: 1, text: null }],
  ['a page from an older server, which does not say', { token: 't' }],
])('shows the picture for %s', async (_what, access) => {
  mockAccess.mockResolvedValue(access);
  await render(<PageScreen />);
  expect(await screen.findByLabelText('Photo of the page')).toBeTruthy();
  expect(screen.queryByTestId('open-pdf')).toBeNull();
});
