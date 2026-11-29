/**
 * The sign-in endpoints, typed. Paths and field names are the API's
 * (blueprints/auth.py in adam-elharouchi/AnalytIQ) — note `newPassword`
 * is camelCase there, unlike everything else.
 */
import type { ApiClient } from '@/api/client';

import type { StoredUser, Tokens } from './tokenStore';

export type SessionResponse = {
  id: string;
  name: string;
  email: string;
  role: string;
  token: string;
  refresh_token: string;
  pending_approval?: boolean;
  requires_password_reset?: boolean;
  message?: string;
};

export function toSession(r: SessionResponse): { user: StoredUser; tokens: Tokens } {
  return {
    user: { id: r.id, name: r.name, email: r.email, role: r.role },
    tokens: { access: r.token, refresh: r.refresh_token },
  };
}

export function authApi(client: ApiClient) {
  const post = <T>(path: string, body: unknown, retry = false) =>
    client.request<T>(path, { body, auth: false, retry });
  return {
    signIn: (email: string, password: string) =>
      // Signing in twice just issues a second session: safe to repeat.
      post<SessionResponse>('/api/users/signin', { email, password }, true),
    signUp: (name: string, email: string, password: string) =>
      post<SessionResponse>('/api/users/signup', { name, email, password }),
    requestMagicLink: (email: string) =>
      post<{ success: boolean; message: string }>('/api/auth/magic-link', { email }),
    consumeMagicLink: (token: string) => post<SessionResponse>('/api/auth/magic-link/consume', { token }),
    forgotPassword: (email: string) => post<{ message?: string }>('/api/users/forgot-password', { email }),
    resetPassword: (token: string, email: string, newPassword: string) =>
      post<{ message?: string }>('/api/users/reset-password', { token, email, newPassword }),
    /**
     * Deletes the account, its files and every card (D-049/D-050 on the
     * server). Never retried: it is the one call that cannot be undone, and
     * its refusals (wrong password) must reach the student as they are.
     */
    deleteAccount: (password: string) =>
      client.request<{ success: boolean }>('/api/users/delete', {
        method: 'DELETE',
        body: password ? { password } : {},
        retry: false,
      }),
    signinMethods: () =>
      client.request<{ password: boolean; magic_link: boolean }>('/api/auth/signin-methods', { auth: false }),
    appConfig: () =>
      client.request<{ min_version: string | null; store_urls: { ios: string | null; android: string | null } }>(
        '/api/v1/app/config',
        { auth: false },
      ),
  };
}
