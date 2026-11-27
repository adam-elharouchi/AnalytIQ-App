/**
 * Which sign-in calls may be repeated after a dropped connection. Repeating
 * the wrong one would send two emails, spend a single-use link, or report
 * "Email already registered" for an account that was just created.
 */
import { createApiClient } from '@/api/client';
import { authApi } from '@/auth/authApi';
import type { TokenStore } from '@/auth/tokenStore';

const store: TokenStore = {
  getTokens: async () => null,
  setTokens: async () => undefined,
  getUser: async () => null,
  setUser: async () => undefined,
  clear: async () => undefined,
};

function callsAfterOneDrop(run: (api: ReturnType<typeof authApi>) => Promise<unknown>) {
  let n = 0;
  const fetchImpl = (async () => {
    n += 1;
    if (n === 1) throw new TypeError('Network request failed');
    return { ok: true, status: 200, json: async () => ({ message: 'ok' }) } as Response;
  }) as unknown as typeof fetch;
  const api = authApi(createApiClient({ baseUrl: 'https://api.test', appVersion: '1.0.0', platform: 'ios', store, fetchImpl }));
  return run(api).then(
    () => n,
    () => n,
  );
}

it.each([
  ['sign in', (a: ReturnType<typeof authApi>) => a.signIn('s@u.edu', 'pw'), 2],
  ['sign-in methods (GET)', (a: ReturnType<typeof authApi>) => a.signinMethods(), 2],
  ['sign up', (a: ReturnType<typeof authApi>) => a.signUp('Sam', 's@u.edu', 'longenough'), 1],
  ['request a magic link', (a: ReturnType<typeof authApi>) => a.requestMagicLink('s@u.edu'), 1],
  ['consume a magic link', (a: ReturnType<typeof authApi>) => a.consumeMagicLink('tok'), 1],
  ['forgot password', (a: ReturnType<typeof authApi>) => a.forgotPassword('s@u.edu'), 1],
])('%s', async (_name, run, expected) => {
  expect(await callsAfterOneDrop(run)).toBe(expected);
});
