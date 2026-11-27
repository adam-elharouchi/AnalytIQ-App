/**
 * Tokens must live in the Keychain/Keystore, readable only while the phone
 * is unlocked and never restored onto another device from a backup.
 */
import * as SecureStore from 'expo-secure-store';

import { secureTokenStore } from '@/auth/tokenStore';

jest.mock('expo-secure-store', () => {
  const mem = new Map<string, string>();
  return {
    WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'WHEN_UNLOCKED_THIS_DEVICE_ONLY',
    WHEN_UNLOCKED: 'WHEN_UNLOCKED',
    getItemAsync: jest.fn(async (k: string) => mem.get(k) ?? null),
    setItemAsync: jest.fn(async (k: string, v: string) => void mem.set(k, v)),
    deleteItemAsync: jest.fn(async (k: string) => void mem.delete(k)),
  };
});

const mocked = SecureStore as jest.Mocked<typeof SecureStore>;

beforeEach(() => jest.clearAllMocks());

it('writes every secret with this-device-only, when-unlocked protection', async () => {
  await secureTokenStore.setTokens({ access: 'a', refresh: 'r' });
  await secureTokenStore.setUser({ id: '1', name: 'Sam', email: 's@u.edu', role: 'student' });
  expect(mocked.setItemAsync).toHaveBeenCalledTimes(3);
  for (const call of mocked.setItemAsync.mock.calls) {
    expect(call[2]).toEqual({ keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
  }
});

it('round-trips, and clear() removes everything', async () => {
  await secureTokenStore.setTokens({ access: 'a', refresh: 'r' });
  expect(await secureTokenStore.getTokens()).toEqual({ access: 'a', refresh: 'r' });
  await secureTokenStore.clear();
  expect(await secureTokenStore.getTokens()).toBeNull();
  expect(await secureTokenStore.getUser()).toBeNull();
});
