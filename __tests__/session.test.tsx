import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { createApiClient } from '@/api/client';
import { SessionProvider, useSession } from '@/auth/session';
import type { StoredUser, TokenStore, Tokens } from '@/auth/tokenStore';

jest.mock('@/api/config', () => ({ APP_VERSION: '1.0.0', PLATFORM: 'ios', API_BASE_URL: 'https://api.test' }));

function memoryStore(tokens: Tokens | null = null, user: StoredUser | null = null): TokenStore & { data: () => unknown } {
  return {
    data: () => ({ tokens, user }),
    getTokens: async () => tokens,
    setTokens: async (t) => void (tokens = t),
    getUser: async () => user,
    setUser: async (u) => void (user = u),
    clear: async () => {
      tokens = null;
      user = null;
    },
  };
}

const json = (status: number, body: unknown) =>
  ({ ok: status >= 200 && status < 300, status, json: async () => body }) as Response;

function setup(store: TokenStore, routes: Record<string, () => Response>) {
  const fetchImpl = (async (url: string) => {
    const path = url.replace('https://api.test', '');
    return (routes[path] ?? (() => json(404, {})))();
  }) as unknown as typeof fetch;
  const client = createApiClient({ baseUrl: 'https://api.test', appVersion: '1.0.0', platform: 'ios', store, fetchImpl });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <SessionProvider client={client} store={store}>
      {children}
    </SessionProvider>
  );
  return renderHook(() => useSession(), { wrapper });
}

const config = () => json(200, { min_version: null, store_urls: { ios: null, android: null } });
const session = (extra = {}) =>
  json(200, { id: 'u1', name: 'Sam Lee', email: 's@u.edu', role: 'student', token: 'acc', refresh_token: 'ref', ...extra });

it('restores a saved session at launch, without asking the network', async () => {
  const store = memoryStore({ access: 'a', refresh: 'r' }, { id: 'u1', name: 'Sam', email: 's@u.edu', role: 'student' });
  const { result } = await setup(store, { '/api/v1/app/config': config });
  await waitFor(() => expect(result.current.status).toBe('signedIn'));
  expect(result.current.user?.name).toBe('Sam');
});

it('starts signed out with nothing saved', async () => {
  const { result } = await setup(memoryStore(), { '/api/v1/app/config': config });
  await waitFor(() => expect(result.current.status).toBe('signedOut'));
});

it('signing in saves the tokens to the secure store', async () => {
  const store = memoryStore();
  const { result } = await setup(store, { '/api/v1/app/config': config, '/api/users/signin': () => session() });
  await waitFor(() => expect(result.current.status).toBe('signedOut'));
  await act(() => result.current.signIn(' s@u.edu ', 'pw'));
  expect(result.current.status).toBe('signedIn');
  expect(store.data()).toMatchObject({ tokens: { access: 'acc', refresh: 'ref' }, user: { email: 's@u.edu' } });
});

it('an account awaiting approval is not signed in, and its tokens are not kept', async () => {
  const store = memoryStore();
  const { result } = await setup(store, {
    '/api/v1/app/config': config,
    '/api/users/signup': () => session({ pending_approval: true, message: 'Pending approval.' }),
  });
  await waitFor(() => expect(result.current.status).toBe('signedOut'));
  let msg: string | null = null;
  await act(async () => {
    msg = await result.current.signUp('Sam', 's@u.edu', 'longenough');
  });
  expect(msg).toBe('Pending approval.');
  expect(result.current.status).toBe('signedOut');
  expect(store.data()).toEqual({ tokens: null, user: null });
});

it('asks for an update when the server minimum is above this build', async () => {
  const { result } = await setup(memoryStore(), {
    '/api/v1/app/config': () =>
      json(200, { min_version: '2.0.0', store_urls: { ios: 'https://apps.apple.com/x', android: null } }),
  });
  await waitFor(() => expect(result.current.updateRequired).toEqual({ minVersion: '2.0.0', storeUrl: 'https://apps.apple.com/x' }));
});

it('signing out removes the tokens', async () => {
  const store = memoryStore({ access: 'a', refresh: 'r' }, { id: 'u1', name: 'Sam', email: 's@u.edu', role: 'student' });
  const { result } = await setup(store, { '/api/v1/app/config': config });
  await waitFor(() => expect(result.current.status).toBe('signedIn'));
  await act(() => result.current.signOut());
  expect(result.current.status).toBe('signedOut');
  expect(store.data()).toEqual({ tokens: null, user: null });
});
