/**
 * Where the session lives on the phone: the iOS Keychain / Android Keystore
 * via expo-secure-store — never AsyncStorage, which is a plain file
 * (docs/NATIVE_APP_PLAN.md, N2).
 *
 * WHEN_UNLOCKED_THIS_DEVICE_ONLY: readable only while the phone is
 * unlocked, and never copied into a backup restored onto another phone.
 */
import * as SecureStore from 'expo-secure-store';

export type StoredUser = { id: string; name: string; email: string; role: string };

export type Tokens = { access: string; refresh: string };

export interface TokenStore {
  getTokens(): Promise<Tokens | null>;
  setTokens(tokens: Tokens): Promise<void>;
  getUser(): Promise<StoredUser | null>;
  setUser(user: StoredUser): Promise<void>;
  clear(): Promise<void>;
}

const KEYS = {
  access: 'analytiq.access_token',
  refresh: 'analytiq.refresh_token',
  user: 'analytiq.user',
} as const;

const OPTS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

export const secureTokenStore: TokenStore = {
  async getTokens() {
    const [access, refresh] = await Promise.all([
      SecureStore.getItemAsync(KEYS.access, OPTS),
      SecureStore.getItemAsync(KEYS.refresh, OPTS),
    ]);
    return access && refresh ? { access, refresh } : null;
  },
  async setTokens({ access, refresh }) {
    await SecureStore.setItemAsync(KEYS.access, access, OPTS);
    await SecureStore.setItemAsync(KEYS.refresh, refresh, OPTS);
  },
  async getUser() {
    const raw = await SecureStore.getItemAsync(KEYS.user, OPTS);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as StoredUser;
    } catch {
      return null;
    }
  },
  async setUser(user) {
    await SecureStore.setItemAsync(KEYS.user, JSON.stringify(user), OPTS);
  },
  async clear() {
    await Promise.all(Object.values(KEYS).map((k) => SecureStore.deleteItemAsync(k, OPTS)));
  },
};
