/**
 * The sign-in routes under the real root layout and the real router: which
 * screen a student ends up on. Expo Router 58.1 ignores a move to a screen
 * whose guard is closed (it used to open the fallback screen instead), so
 * these screens have to land somewhere the student is allowed to be.
 */
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import { Text } from 'react-native';

import AuthLayout, { unstable_settings } from '@/app/(auth)/_layout';
import ForgotPassword from '@/app/(auth)/forgot-password';
import SignIn from '@/app/(auth)/sign-in';
import SignUp from '@/app/(auth)/sign-up';
import RootLayout from '@/app/_layout';
import ResetPassword from '@/app/reset-password';
import SignInLink from '@/app/signin-link';
import { useSession } from '@/auth/session';

const mockStore: { tokens: unknown; user: unknown } = { tokens: null, user: null };
const mockFetch = jest.fn();
jest.mock('@/api/config', () => ({ APP_VERSION: '1.0.0', PLATFORM: 'ios', API_BASE_URL: 'https://api.test' }));
jest.mock('@/api', () => ({
  api: jest.requireActual('@/api/client').createApiClient({
    baseUrl: 'https://api.test',
    appVersion: '1.0.0',
    platform: 'ios',
    store: jest.requireMock('@/auth/tokenStore').secureTokenStore,
    fetchImpl: (url: string) => mockFetch(url),
  }),
}));
// Decoration, and the router's test kit swaps out the animation library it needs.
jest.mock('@/components/FloatingWindows', () => ({ FloatingWindows: () => null }));
jest.mock('@/sync/useForegroundSync', () => ({ useForegroundSync: () => undefined }));
// Slow on purpose: the session must not be read until this has finished.
let mockReinstalled = false;
jest.mock('@/auth/reinstall', () => ({
  clearAfterReinstall: async () => {
    await new Promise((done) => setTimeout(done, 20));
    if (mockReinstalled) await jest.requireMock('@/auth/tokenStore').secureTokenStore.clear();
  },
}));
jest.mock('@/auth/tokenStore', () => ({
  secureTokenStore: {
    getTokens: async () => mockStore.tokens,
    setTokens: async (t: unknown) => void (mockStore.tokens = t),
    getUser: async () => mockStore.user,
    setUser: async (u: unknown) => void (mockStore.user = u),
    clear: async () => {
      mockStore.tokens = null;
      mockStore.user = null;
    },
  },
}));

const json = (status: number, body: unknown) =>
  ({ ok: status >= 200 && status < 300, status, json: async () => body, headers: new Headers() }) as unknown as Response;
const session = { id: 'u1', name: 'Sam', email: 's@u.edu', role: 'student', token: 'acc', refresh_token: 'ref' };
const answers: Record<string, () => Response> = {
  '/api/v1/app/config': () => json(200, { min_version: null, store_urls: { ios: null, android: null } }),
  '/api/auth/signin-methods': () => json(200, { password: true, magic_link: true }),
  '/api/auth/magic-link/consume': () => json(200, session),
  '/api/users/signin': () => json(200, session),
  '/api/users/reset-password': () => json(200, { message: 'ok' }),
};

const stub = (name: string) =>
  function Stub() {
    return <Text>{name}</Text>;
  };
function Home() {
  const { signOut } = useSession();
  return <Text onPress={signOut}>HOME</Text>;
}
const open = async (initialUrl: string) =>
  renderRouter(
    {
      _layout: RootLayout,
      '(auth)/_layout': { default: AuthLayout, unstable_settings },
      '(auth)/sign-in': SignIn,
      '(auth)/sign-up': SignUp,
      '(auth)/forgot-password': ForgotPassword,
      '(tabs)/index': Home,
      review: stub('review'),
      camera: stub('camera'),
      'check/[sourceId]': stub('check'),
      'deck/[sourceId]': stub('deck'),
      'practice/[sourceId]': stub('practice'),
      'problem/[sourceId]': stub('problem'),
      'page/[id]': stub('page'),
      'delete-account': stub('delete-account'),
      settings: stub('settings'),
      'signin-link': SignInLink,
      'reset-password': ResetPassword,
    },
    { initialUrl },
  );

const signedIn = () => {
  mockStore.tokens = { access: 'a', refresh: 'r' };
  mockStore.user = { id: 'u1', name: 'Sam', email: 's@u.edu', role: 'student' };
};

beforeEach(() => {
  mockStore.tokens = null;
  mockStore.user = null;
  mockReinstalled = false;
  mockFetch.mockImplementation(async (url: string) =>
    (answers[url.replace('https://api.test', '')] ?? (() => json(404, {})))(),
  );
});

it('a reinstalled app opens on sign in, whoever was signed in before', async () => {
  signedIn();
  mockReinstalled = true;
  await open('/');
  expect(await screen.findByText('Create an account')).toBeTruthy();
  expect(screen.queryByText('HOME')).toBeNull();
});

it('a tapped sign-in link ends on Home', async () => {
  await open('/signin-link?token=t');
  expect(await screen.findByText('HOME')).toBeTruthy();
  await waitFor(() => expect(screen.queryByText('Signing you in…')).toBeNull());
});

it('a tapped sign-in link ends on Home when already signed in', async () => {
  signedIn();
  await open('/signin-link?token=t');
  expect(await screen.findByText('HOME')).toBeTruthy();
  await waitFor(() => expect(screen.queryByText('Signing you in…')).toBeNull());
});

it('a broken sign-in link goes back to sign in when signed out', async () => {
  await open('/signin-link');
  await fireEvent.press(await screen.findByText('Back to sign in'));
  expect(await screen.findByText('Create an account')).toBeTruthy();
});

it('a broken sign-in link leaves its screen when already signed in', async () => {
  signedIn();
  await open('/signin-link');
  await fireEvent.press(await screen.findByText('Back to sign in'));
  expect(await screen.findByText('HOME')).toBeTruthy();
});

it('leaving a reset link works when already signed in', async () => {
  signedIn();
  await open('/reset-password?token=t&email=s@u.edu');
  await fireEvent.press(await screen.findByText('Back to sign in'));
  expect(await screen.findByText('HOME')).toBeTruthy();
});

it('a finished reset signs the phone out and goes to sign in', async () => {
  signedIn();
  await open('/reset-password?token=t&email=s@u.edu');
  await fireEvent.changeText(await screen.findByTestId('password'), 'a-new-test-value');
  await fireEvent.press(screen.getByTestId('submit'));
  await fireEvent.press(await screen.findByTestId('to-sign-in'));
  expect(await screen.findByText('Create an account')).toBeTruthy();
});

it('sign in, create account and back again', async () => {
  await open('/sign-in');
  await fireEvent.press(await screen.findByText('Create an account'));
  await waitFor(() => expect(screen).toHavePathname('/sign-up'));
  await act(async () => undefined);
  await fireEvent.press(screen.getAllByText('Sign in').at(-1)!);
  await waitFor(() => expect(screen).toHavePathname('/sign-in'));
});

it('signing in with a password lands on Home, and signing out returns to sign in', async () => {
  await open('/sign-in');
  await fireEvent.changeText(await screen.findByTestId('email'), 's@u.edu');
  await fireEvent.press(screen.getByTestId('toggle-mode'));
  await fireEvent.changeText(await screen.findByTestId('password'), 'a-test-value');
  await fireEvent.press(screen.getByTestId('submit'));
  await fireEvent.press(await screen.findByText('HOME'));
  expect(await screen.findByText('Create an account')).toBeTruthy();
  expect(screen.queryByText('HOME')).toBeNull();
});
