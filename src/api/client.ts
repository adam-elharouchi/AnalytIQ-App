/**
 * The one door to the API. Every request:
 *  - carries the app's version and platform, so the server's 426 gate
 *    (D-051) can tell an outdated build to update;
 *  - carries the access token as a bearer header (no cookies — N1 made
 *    every student route work this way);
 *  - on a 401, renews the session once with the refresh token and retries.
 *
 * Built as a factory so tests can hand it a fake fetch and a fake store.
 */
import type { TokenStore, Tokens } from '@/auth/tokenStore';

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export type UpdateRequired = { minVersion: string | null; storeUrl: string | null };

export type ClientHooks = {
  /** The refresh token was refused: the student must sign in again. */
  onSessionExpired?: () => void;
  /** The server answered 426: this build is too old to be served. */
  onUpdateRequired?: (info: UpdateRequired) => void;
};

export type ClientOptions = {
  baseUrl: string;
  appVersion: string;
  platform: 'ios' | 'android';
  store: TokenStore;
  fetchImpl?: typeof fetch;
  hooks?: ClientHooks;
};

export type RequestOptions = {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  /** Sent as JSON, except a FormData, which goes as a file upload. */
  body?: unknown;
  /** false for sign-in, sign-up and the other doors you use before a session exists. */
  auth?: boolean;
  /**
   * Try once more if the connection drops before any answer arrives.
   * Defaults to true for GET and false otherwise: repeating a POST is only
   * safe when doing it twice changes nothing (sign-in, refresh). Sign-up, a
   * magic-link request or consuming a single-use link must not be repeated.
   */
  retry?: boolean;
};

export const NETWORK_MESSAGE = "Can't reach AnalytIQ. Check your connection and try again.";
const GENERIC_MESSAGE = 'Something went wrong on our side. Please try again.';

export function createApiClient(opts: ClientOptions) {
  const doFetch = opts.fetchImpl ?? fetch;
  const hooks: ClientHooks = { ...opts.hooks };
  // One renewal at a time: five requests failing together must not spend the
  // refresh token five times (the server rotates it, so four would lose).
  let refreshing: Promise<Tokens | null> | null = null;

  function headersFor(access: string | null): Record<string, string> {
    const headers: Record<string, string> = {
      'X-AnalytIQ-App-Version': opts.appVersion,
      'X-AnalytIQ-Platform': opts.platform,
    };
    if (access) headers.Authorization = `Bearer ${access}`;
    return headers;
  }

  async function send(path: string, o: RequestOptions, access: string | null): Promise<Response> {
    const headers: Record<string, string> = { Accept: 'application/json', ...headersFor(access) };
    // A file upload sets its own Content-Type: it has to name the boundary.
    const isForm = o.body instanceof FormData;
    if (o.body !== undefined && !isForm) headers['Content-Type'] = 'application/json';
    const method = o.method ?? (o.body === undefined ? 'GET' : 'POST');
    const body = o.body === undefined ? undefined : isForm ? (o.body as FormData) : JSON.stringify(o.body);
    const init = { method, headers, body };
    // iOS reuses idle connections, and one that died while idle (a VPN, a
    // sleeping radio, an HTTP/3 keep-alive timeout) fails at once with
    // "The network connection was lost" (-1005). iOS does not retry a POST
    // itself. Found in the Simulator on 2026-11-27: a sign-in ~70 s after
    // the last request failed this way while the server was healthy.
    const attempts = (o.retry ?? method === 'GET') ? 2 : 1;
    for (let i = 1; ; i++) {
      try {
        return await doFetch(`${opts.baseUrl}${path}`, init);
      } catch {
        if (i >= attempts) throw new ApiError(NETWORK_MESSAGE, 0, 'network');
      }
    }
  }

  async function readJson(res: Response): Promise<Record<string, unknown>> {
    try {
      const data = await res.json();
      return data && typeof data === 'object' ? (data as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  }

  async function refresh(): Promise<Tokens | null> {
    if (!refreshing) {
      refreshing = (async () => {
        const current = await opts.store.getTokens();
        if (!current) return null;
        const res = await send('/api/users/refresh', { body: { refresh_token: current.refresh }, retry: true }, null);
        if (!res.ok) {
          // Only a definite "no" ends the session. A 5xx or a dropped
          // connection is not the student's fault and must not sign them out.
          if (res.status === 401 || res.status === 403) {
            await opts.store.clear();
            hooks.onSessionExpired?.();
          }
          return null;
        }
        const data = await readJson(res);
        const next = { access: String(data.token ?? ''), refresh: String(data.refresh_token ?? '') };
        if (!next.access || !next.refresh) return null;
        await opts.store.setTokens(next);
        return next;
      })().finally(() => {
        refreshing = null;
      });
    }
    return refreshing;
  }

  async function request<T = Record<string, unknown>>(path: string, o: RequestOptions = {}): Promise<T> {
    const auth = o.auth ?? true;
    let access = auth ? ((await opts.store.getTokens())?.access ?? null) : null;
    let res = await send(path, o, access);

    if (res.status === 401 && auth && access) {
      const renewed = await refresh();
      if (renewed) {
        access = renewed.access;
        res = await send(path, o, access);
      }
    }

    const data = await readJson(res);

    if (res.status === 426) {
      const info: UpdateRequired = {
        minVersion: (data.min_version as string) ?? null,
        storeUrl: (data.store_url as string) ?? null,
      };
      hooks.onUpdateRequired?.(info);
      throw new ApiError(String(data.error ?? 'Please update AnalytIQ.'), 426, 'update_required');
    }
    if (!res.ok) {
      const message = typeof data.error === 'string' && data.error ? data.error : GENERIC_MESSAGE;
      // A daily-limit 429 names its `scope` (daily, questions, grading); a
      // rate-limit 429 does not. Keep it so the two can be told apart.
      const code = typeof data.code === 'string' ? data.code : typeof data.scope === 'string' ? data.scope : undefined;
      throw new ApiError(message, res.status, code);
    }
    return data as T;
  }

  return {
    request,
    /**
     * An address and headers for an image view, which loads by itself. It
     * cannot renew a session, so use it after a request has just worked.
     */
    async imageSource(path: string): Promise<{ uri: string; headers: Record<string, string> }> {
      const access = (await opts.store.getTokens())?.access ?? null;
      return { uri: `${opts.baseUrl}${path}`, headers: headersFor(access) };
    },
    /** The session layer sets these once it is mounted. */
    setHooks(next: ClientHooks) {
      Object.assign(hooks, next);
    },
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;
