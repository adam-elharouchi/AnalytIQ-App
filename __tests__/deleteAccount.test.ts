import { ApiError, createApiClient } from '@/api/client';
import { authApi } from '@/auth/authApi';
import { deleteAccount, deleteErrorMessage } from '@/auth/deleteAccount';
import type { TokenStore } from '@/auth/tokenStore';
import { wipeThisPhone } from '@/auth/wipe';

describe('deleting the account', () => {
  it('deletes on the server first, then wipes the phone, then signs out', async () => {
    const order: string[] = [];
    await deleteAccount(
      {
        deleteAccount: async (p) => void order.push(`delete:${p}`),
        wipe: async () => void order.push('wipe'),
        signOut: async () => void order.push('signOut'),
      },
      'pw',
    );
    expect(order).toEqual(['delete:pw', 'wipe', 'signOut']);
  });
  it('leaves everything on the phone when the server refuses, so the student can try again', async () => {
    const wipe = jest.fn();
    const signOut = jest.fn();
    await expect(
      deleteAccount({ deleteAccount: () => Promise.reject(new ApiError('Password is incorrect', 403)), wipe, signOut }, 'typo'),
    ).rejects.toThrow();
    expect(wipe).not.toHaveBeenCalled();
    expect(signOut).not.toHaveBeenCalled();
  });
  it('says plainly what went wrong, and that nothing was deleted', () => {
    expect(deleteErrorMessage(new ApiError('Password is incorrect', 403))).toBe("That password isn't right. Nothing was deleted.");
    expect(deleteErrorMessage(new ApiError('Password confirmation required', 400))).toBe(
      "Type your password to confirm it's you. Nothing was deleted.",
    );
    const files = 'We could not remove your uploaded files, so nothing was deleted. Please try again in a minute.';
    expect(deleteErrorMessage(new ApiError(files, 503))).toBe(files);
  });
});

it('wipes every part of the phone even if one part fails', async () => {
  const done: string[] = [];
  await wipeThisPhone({
    clearReviews: () => Promise.reject(new Error('locked')),
    clearSaved: async () => void done.push('saved'),
    clearPageFiles: async () => void done.push('pages'),
    forgetReminders: async () => void done.push('reminders'),
  });
  expect(done.sort()).toEqual(['pages', 'reminders', 'saved']);
});

it('never retries a deletion on its own', async () => {
  const store: TokenStore = {
    getTokens: async () => ({ access: 'a', refresh: 'r' }),
    setTokens: async () => undefined,
    getUser: async () => null,
    setUser: async () => undefined,
    clear: async () => undefined,
  };
  let n = 0;
  const fetchImpl = (async () => {
    n += 1;
    throw new TypeError('Network request failed');
  }) as unknown as typeof fetch;
  const calls = authApi(createApiClient({ baseUrl: 'https://api.test', appVersion: '1', platform: 'ios', store, fetchImpl }));
  await expect(calls.deleteAccount('pw')).rejects.toThrow();
  expect(n).toBe(1);
});
