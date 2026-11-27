/**
 * The API client is the app's whole relationship with the server. These
 * tests drive it with a fake fetch that behaves like the real API.
 */
import { ApiError, createApiClient, NETWORK_MESSAGE } from '@/api/client';
import type { TokenStore, Tokens } from '@/auth/tokenStore';

function memoryStore(initial: Tokens | null = { access: 'old-access', refresh: 'old-refresh' }) {
  let tokens = initial;
  const store: TokenStore & { cleared: number } = {
    cleared: 0,
    getTokens: async () => tokens,
    setTokens: async (t) => {
      tokens = t;
    },
    getUser: async () => null,
    setUser: async () => undefined,
    clear: async () => {
      tokens = null;
      store.cleared += 1;
    },
  };
  return { store, current: () => tokens };
}

const json = (status: number, body: unknown) =>
  ({ ok: status >= 200 && status < 300, status, json: async () => body }) as Response;

type Call = { url: string; init: RequestInit };

function fakeFetch(handler: (url: string, init: RequestInit) => Response | Promise<Response>) {
  const calls: Call[] = [];
  const impl = jest.fn(async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return handler(url, init);
  });
  return { impl: impl as unknown as typeof fetch, calls };
}

const headerOf = (c: Call, name: string) => (c.init.headers as Record<string, string>)[name];

function client(fetchImpl: typeof fetch, store: TokenStore, hooks = {}) {
  return createApiClient({
    baseUrl: 'https://api.test',
    appVersion: '1.2.0',
    platform: 'ios',
    store,
    fetchImpl,
    hooks,
  });
}

describe('every request', () => {
  it('carries the app version, the platform and the bearer token', async () => {
    const { store } = memoryStore();
    const f = fakeFetch(() => json(200, { ok: true }));
    await client(f.impl, store).request('/api/v1/student/sources');
    const c = f.calls[0];
    expect(c.url).toBe('https://api.test/api/v1/student/sources');
    expect(headerOf(c, 'X-AnalytIQ-App-Version')).toBe('1.2.0');
    expect(headerOf(c, 'X-AnalytIQ-Platform')).toBe('ios');
    expect(headerOf(c, 'Authorization')).toBe('Bearer old-access');
  });

  it('sends no token to the doors used before signing in', async () => {
    const { store } = memoryStore();
    const f = fakeFetch(() => json(200, {}));
    await client(f.impl, store).request('/api/users/signin', { body: { email: 'a@b.co' }, auth: false });
    expect(headerOf(f.calls[0], 'Authorization')).toBeUndefined();
    expect(f.calls[0].init.method).toBe('POST');
  });
});

describe('an expired access token', () => {
  it('is renewed once and the request retried with the new token', async () => {
    const { store, current } = memoryStore();
    const f = fakeFetch((url, init) => {
      if (url.endsWith('/api/users/refresh')) return json(200, { token: 'new-access', refresh_token: 'new-refresh' });
      const auth = (init.headers as Record<string, string>).Authorization;
      return auth === 'Bearer new-access' ? json(200, { items: [] }) : json(401, { error: 'Token expired' });
    });
    const res = await client(f.impl, store).request('/api/v1/student/sources');
    expect(res).toEqual({ items: [] });
    expect(current()).toEqual({ access: 'new-access', refresh: 'new-refresh' });
    const refreshCall = f.calls.find((c) => c.url.endsWith('/refresh'))!;
    expect(JSON.parse(String(refreshCall.init.body))).toEqual({ refresh_token: 'old-refresh' });
  });

  it('is renewed only once when several requests fail together', async () => {
    // The server rotates the refresh token. Spending it twice would make the
    // second renewal fail and sign the student out for no reason.
    const { store } = memoryStore();
    let refreshes = 0;
    const f = fakeFetch(async (url, init) => {
      if (url.endsWith('/api/users/refresh')) {
        refreshes += 1;
        await new Promise((r) => setTimeout(r, 5));
        return json(200, { token: 'new-access', refresh_token: 'new-refresh' });
      }
      const auth = (init.headers as Record<string, string>).Authorization;
      return auth === 'Bearer new-access' ? json(200, {}) : json(401, {});
    });
    const c = client(f.impl, store);
    await Promise.all([c.request('/a'), c.request('/b'), c.request('/c')]);
    expect(refreshes).toBe(1);
  });

  it('ends the session when the server refuses the refresh token', async () => {
    const { store, current } = memoryStore();
    const onSessionExpired = jest.fn();
    const f = fakeFetch((url) =>
      url.endsWith('/refresh') ? json(401, { error: 'Session expired. Please sign in again.' }) : json(401, {}),
    );
    await expect(client(f.impl, store, { onSessionExpired }).request('/a')).rejects.toMatchObject({ status: 401 });
    expect(current()).toBeNull();
    expect(onSessionExpired).toHaveBeenCalledTimes(1);
  });

  it('keeps the session when the refresh fails for a reason that is not the student', async () => {
    // A 500 or a dropped connection must not sign anyone out.
    const { store, current } = memoryStore();
    const onSessionExpired = jest.fn();
    const f = fakeFetch((url) => (url.endsWith('/refresh') ? json(503, {}) : json(401, {})));
    await expect(client(f.impl, store, { onSessionExpired }).request('/a')).rejects.toBeInstanceOf(ApiError);
    expect(current()).toEqual({ access: 'old-access', refresh: 'old-refresh' });
    expect(onSessionExpired).not.toHaveBeenCalled();
  });

  it('is not renewed on a wrong password at sign-in', async () => {
    const { store } = memoryStore(null);
    const f = fakeFetch(() => json(401, { error: 'Invalid email or password' }));
    await expect(
      client(f.impl, store).request('/api/users/signin', { body: {}, auth: false }),
    ).rejects.toThrow('Invalid email or password');
    expect(f.calls).toHaveLength(1);
  });
});

describe('an outdated build', () => {
  it('reports 426 to the app with the store link, and throws', async () => {
    const { store } = memoryStore();
    const onUpdateRequired = jest.fn();
    const f = fakeFetch(() =>
      json(426, {
        error: 'This version of AnalytIQ is no longer supported. Please update the app.',
        code: 'update_required',
        min_version: '1.3.0',
        store_url: 'https://apps.apple.com/app/x',
      }),
    );
    await expect(client(f.impl, store, { onUpdateRequired }).request('/a')).rejects.toMatchObject({
      status: 426,
      code: 'update_required',
    });
    expect(onUpdateRequired).toHaveBeenCalledWith({ minVersion: '1.3.0', storeUrl: 'https://apps.apple.com/app/x' });
  });
});

describe('failures a student sees', () => {
  it("passes the API's own message through", async () => {
    const { store } = memoryStore();
    const f = fakeFetch(() => json(400, { error: 'Email already registered' }));
    await expect(client(f.impl, store).request('/x', { body: {}, auth: false })).rejects.toThrow(
      'Email already registered',
    );
  });

  it('turns a dropped connection into a sentence that says what to do', async () => {
    const { store } = memoryStore();
    const f = fakeFetch(() => {
      throw new TypeError('Network request failed');
    });
    await expect(client(f.impl, store).request('/x')).rejects.toMatchObject({ status: 0, message: NETWORK_MESSAGE });
  });
});

describe('a connection that drops before any answer', () => {
  // iOS fails a request at once on a reused connection that died while idle
  // ("The network connection was lost", -1005). Seen in the Simulator.
  const dropsOnce = (then: () => Response) => {
    let n = 0;
    return fakeFetch(() => {
      n += 1;
      if (n === 1) throw new TypeError('Network request failed');
      return then();
    });
  };

  it('is retried once for a GET, and the student never sees it', async () => {
    const { store } = memoryStore();
    const f = dropsOnce(() => json(200, { items: [] }));
    await expect(client(f.impl, store).request('/api/v1/student/sources')).resolves.toEqual({ items: [] });
    expect(f.calls).toHaveLength(2);
  });

  it('is retried for a POST that is safe to repeat', async () => {
    const { store } = memoryStore(null);
    const f = dropsOnce(() => json(200, { ok: true }));
    await client(f.impl, store).request('/api/users/signin', { body: {}, auth: false, retry: true });
    expect(f.calls).toHaveLength(2);
  });

  it('is not retried for a POST by default: it might create something twice', async () => {
    const { store } = memoryStore(null);
    const f = dropsOnce(() => json(200, {}));
    await expect(
      client(f.impl, store).request('/api/users/signup', { body: {}, auth: false }),
    ).rejects.toMatchObject({ status: 0 });
    expect(f.calls).toHaveLength(1);
  });

  it('gives up after the one retry', async () => {
    const { store } = memoryStore();
    const f = fakeFetch(() => {
      throw new TypeError('Network request failed');
    });
    await expect(client(f.impl, store).request('/a')).rejects.toMatchObject({ message: NETWORK_MESSAGE });
    expect(f.calls).toHaveLength(2);
  });

  it('is retried while renewing the session too', async () => {
    const { store, current } = memoryStore();
    let refreshCalls = 0;
    const f = fakeFetch((url, init) => {
      if (url.endsWith('/api/users/refresh')) {
        refreshCalls += 1;
        if (refreshCalls === 1) throw new TypeError('Network request failed');
        return json(200, { token: 'new-access', refresh_token: 'new-refresh' });
      }
      const auth = (init.headers as Record<string, string>).Authorization;
      return auth === 'Bearer new-access' ? json(200, {}) : json(401, {});
    });
    await client(f.impl, store).request('/a');
    expect(refreshCalls).toBe(2);
    expect(current()?.access).toBe('new-access');
  });
});

describe('the two kinds of 429', () => {
  // The server uses 429 for a burst of requests and for a daily limit.
  // Showing "too many tries" for a daily limit would hide the real reason.
  const { messageFor } = jest.requireActual('@/lib/errors') as typeof import('@/lib/errors');

  it("shows a daily limit's own sentence", async () => {
    const { store } = memoryStore();
    const f = fakeFetch(() => json(429, { error: 'That would be 35 pages today, over your daily limit of 30.', scope: 'daily', limit: 30 }));
    const err = await client(f.impl, store).request('/x', { body: {} }).catch((e) => e);
    expect(messageFor(err)).toBe('That would be 35 pages today, over your daily limit of 30.');
  });

  it('turns a bare rate limit into words a student understands', async () => {
    const { store } = memoryStore();
    const f = fakeFetch(() => json(429, { error: '10 per 1 minute' }));
    const err = await client(f.impl, store).request('/x', { body: {} }).catch((e) => e);
    expect(messageFor(err)).toBe('Too many tries in a row. Wait a few minutes, then try again.');
  });
});
