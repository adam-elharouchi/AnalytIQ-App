/** Adding a PDF on the Scan tab: picking one, and what happens when that goes wrong. */
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import ScanScreen from '@/app/(tabs)/scan';

const mockPick = jest.fn();
const mockUpload = jest.fn();
const mockPush = jest.fn();
let mockPages: { key: string; uri: string }[] = [];
jest.mock('@/api', () => ({ api: {} }));
jest.mock('@/scan/deviceDeps', () => ({ deviceUploadDeps: {} }));
jest.mock('@/scan/draft', () => ({
  ...jest.requireActual('@/scan/draft'),
  useDraftPages: () => mockPages,
}));
jest.mock('@/scan/upload', () => ({ ...jest.requireActual('@/scan/upload'), uploadPdf: (...a: unknown[]) => mockUpload(...a) }));
jest.mock('expo-document-picker', () => ({ getDocumentAsync: () => mockPick() }));
jest.mock('expo-image-picker', () => ({}));
jest.mock('expo-image', () => ({ Image: () => null }));
jest.mock('expo-router', () => ({ router: { push: (...a: unknown[]) => mockPush(...a) } }));
jest.mock('expo-router/js-tabs', () => ({ useBottomTabBarHeight: () => 0 }));
jest.mock('lucide-react-native', () => ({ Camera: () => null, FileText: () => null, ImagePlus: () => null, X: () => null }));

const picked = (over = {}) => ({ canceled: false, assets: [{ uri: 'file:///w4.pdf', name: 'Week_4.pdf', size: 5000, ...over }] });

beforeEach(() => {
  [mockPick, mockUpload, mockPush].forEach((m) => m.mockReset());
  mockPages = [];
});

it('sends the picked PDF and says so when only the first 50 pages fit', async () => {
  mockPick.mockResolvedValue(picked());
  mockUpload.mockResolvedValue({ sourceId: 's9', pagesQueued: 50, pagesInPdf: 120 });
  await render(<ScanScreen />);
  await fireEvent.press(screen.getByTestId('open-pdf'));
  expect(await screen.findByText('Week_4.pdf')).toBeTruthy();
  await fireEvent.press(screen.getByText('Read this PDF'));
  await waitFor(() =>
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/check/[sourceId]', params: { sourceId: 's9', read: 50, of: 120 } }),
  );
  expect(screen.queryByTestId('picked-pdf')).toBeNull();
});

it('keeps the PDF on screen, with the reason, when the server refuses it', async () => {
  mockPick.mockResolvedValue(picked());
  mockUpload.mockRejectedValue(new Error('no'));
  await render(<ScanScreen />);
  await fireEvent.press(screen.getByTestId('open-pdf'));
  await fireEvent.press(await screen.findByText('Read this PDF'));
  expect(await screen.findByText('Read this PDF')).toBeTruthy();
  expect(screen.getByTestId('picked-pdf')).toBeTruthy();
  expect(mockPush).not.toHaveBeenCalled();
});

it('opens one picker however often it is tapped, and can open it again afterwards', async () => {
  await render(<ScanScreen />);
  const button = screen.getByTestId('open-pdf');
  mockPick.mockResolvedValue(picked());
  mockPick.mockImplementationOnce(async () => {
    await fireEvent.press(button); // tapped again while the first picker is still opening
    return { canceled: true };
  });
  await fireEvent.press(button);
  expect(mockPick).toHaveBeenCalledTimes(1);
  await fireEvent.press(button);
  expect(mockPick).toHaveBeenCalledTimes(2);
  expect(await screen.findByTestId('picked-pdf')).toBeTruthy();
});

it('says so when the phone cannot open the file', async () => {
  mockPick.mockRejectedValue(new Error('not downloaded'));
  await render(<ScanScreen />);
  await fireEvent.press(screen.getByTestId('open-pdf'));
  expect(await screen.findByText(/couldn't be opened/)).toBeTruthy();
});

it('keeps a PDF and photos apart', async () => {
  mockPages = [{ key: 'a', uri: 'file:///a.jpg' }];
  await render(<ScanScreen />);
  await fireEvent.press(screen.getByTestId('open-pdf'));
  expect(await screen.findByText(/goes in a scan on its own/)).toBeTruthy();
  expect(mockPick).not.toHaveBeenCalled();
});
