/**
 * Who is signed in, and the actions that change it. The root layout reads
 * `status` to decide between the sign-in screens and the tabs.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import type { ApiClient, UpdateRequired } from '@/api/client';
import { APP_VERSION, PLATFORM } from '@/api/config';
import { isBelowMinimum } from '@/lib/version';

import { authApi, toSession, type SessionResponse } from './authApi';
import type { StoredUser, TokenStore } from './tokenStore';

export type SessionStatus = 'loading' | 'signedOut' | 'signedIn';

type SessionValue = {
  status: SessionStatus;
  user: StoredUser | null;
  updateRequired: UpdateRequired | null;
  signIn(email: string, password: string): Promise<void>;
  /** Resolves to a message when the account exists but cannot sign in yet. */
  signUp(name: string, email: string, password: string): Promise<string | null>;
  requestMagicLink(email: string): Promise<string>;
  consumeMagicLink(token: string): Promise<void>;
  forgotPassword(email: string): Promise<void>;
  resetPassword(token: string, email: string, newPassword: string): Promise<void>;
  signOut(): Promise<void>;
};

const SessionContext = createContext<SessionValue | null>(null);

export function SessionProvider({
  client,
  store,
  beforeRestore,
  children,
}: {
  client: ApiClient;
  store: TokenStore;
  /** Runs to the end before the saved session is read. Must not throw. */
  beforeRestore?: () => Promise<void>;
  children: ReactNode;
}) {
  const [status, setStatus] = useState<SessionStatus>('loading');
  const [user, setUser] = useState<StoredUser | null>(null);
  const [updateRequired, setUpdateRequired] = useState<UpdateRequired | null>(null);
  const calls = useMemo(() => authApi(client), [client]);

  useEffect(() => {
    client.setHooks({
      onSessionExpired: () => {
        setUser(null);
        setStatus('signedOut');
      },
      onUpdateRequired: setUpdateRequired,
    });
  }, [client]);

  // Launch: restore the session from the Keychain, and ask the server
  // whether this build is still supported. The version check never blocks
  // launch — offline, the student keeps studying.
  useEffect(() => {
    let alive = true;
    (async () => {
      await beforeRestore?.();
      const [tokens, saved] = await Promise.all([store.getTokens(), store.getUser()]);
      if (!alive) return;
      if (tokens && saved) {
        setUser(saved);
        setStatus('signedIn');
      } else {
        setStatus('signedOut');
      }
    })();
    calls
      .appConfig()
      .then((cfg) => {
        if (alive && isBelowMinimum(APP_VERSION, cfg.min_version)) {
          setUpdateRequired({ minVersion: cfg.min_version, storeUrl: cfg.store_urls?.[PLATFORM] ?? null });
        }
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [calls, store, beforeRestore]);

  const adopt = useCallback(
    async (r: SessionResponse) => {
      const { user: u, tokens } = toSession(r);
      await store.setTokens(tokens);
      await store.setUser(u);
      setUser(u);
      setStatus('signedIn');
    },
    [store],
  );

  const value = useMemo<SessionValue>(
    () => ({
      status,
      user,
      updateRequired,
      signIn: async (email, password) => adopt(await calls.signIn(email.trim(), password)),
      signUp: async (name, email, password) => {
        const r = await calls.signUp(name.trim(), email.trim(), password);
        // An account awaiting approval gets tokens it cannot use yet.
        if (r.pending_approval) return r.message ?? 'Your account is waiting for approval.';
        await adopt(r);
        return null;
      },
      requestMagicLink: async (email) => (await calls.requestMagicLink(email.trim())).message,
      consumeMagicLink: async (token) => adopt(await calls.consumeMagicLink(token)),
      forgotPassword: async (email) => {
        await calls.forgotPassword(email.trim());
      },
      resetPassword: async (token, email, newPassword) => {
        await calls.resetPassword(token, email, newPassword);
      },
      // The API has no sign-out endpoint: a session ends when its tokens are
      // gone. A password change bumps token_version and revokes the rest.
      signOut: async () => {
        await store.clear();
        setUser(null);
        setStatus('signedOut');
      },
    }),
    [status, user, updateRequired, calls, adopt, store],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionValue {
  const v = useContext(SessionContext);
  if (!v) throw new Error('useSession must be used inside <SessionProvider>');
  return v;
}
