/**
 * Requests that cost money or change state must not be repeated by the
 * client's automatic retry: a question is a paid AI call counted against a
 * daily limit, and a review reschedules the card each time it arrives.
 */
import { createApiClient } from '@/api/client';
import { studentApi } from '@/api/student';
import type { TokenStore } from '@/auth/tokenStore';

const store: TokenStore = {
  getTokens: async () => ({ access: 'a', refresh: 'r' }),
  setTokens: async () => undefined,
  getUser: async () => null,
  setUser: async () => undefined,
  clear: async () => undefined,
};

function attemptsAfterOneDrop(run: (api: ReturnType<typeof studentApi>) => Promise<unknown>) {
  let n = 0;
  const fetchImpl = (async () => {
    n += 1;
    if (n === 1) throw new TypeError('Network request failed');
    return { ok: true, status: 200, json: async () => ({}) } as Response;
  }) as unknown as typeof fetch;
  const api = studentApi(createApiClient({ baseUrl: 'https://api.test', appVersion: '1.0.0', platform: 'ios', store, fetchImpl }));
  return run(api).then(
    () => n,
    () => n,
  );
}

it.each([
  ['ask a question', (a: ReturnType<typeof studentApi>) => a.ask('c-1', 'Why?', []), 1],
  ['rate a card', (a: ReturnType<typeof studentApi>) => a.review('c-1', 3), 1],
  ['load the home screen (GET)', (a: ReturnType<typeof studentApi>) => a.home(), 2],
  ['save corrected page text (idempotent PUT)', (a: ReturnType<typeof studentApi>) => a.savePageText('p-1', 'x'), 2],
])('%s', async (_name, run, expected) => {
  expect(await attemptsAfterOneDrop(run)).toBe(expected);
});

it.each([
  ['load the Decks list (GET)', (a: ReturnType<typeof studentApi>) => a.sources(), 2],
  ['edit a card (sets fields, safe to repeat)', (a: ReturnType<typeof studentApi>) => a.updateCard('c-1', { front: 'x' }), 2],
  ['delete a card (soft, safe to repeat)', (a: ReturnType<typeof studentApi>) => a.deleteCard('c-1'), 2],
])('%s', async (_name, run, expected) => {
  expect(await attemptsAfterOneDrop(run)).toBe(expected);
});

it.each([
  ['answer a practice question (records an attempt, may be a paid marking)', (a: ReturnType<typeof studentApi>) => a.attempt('e-1', '42'), 1],
  ['mark a saved answer (paid marking)', (a: ReturnType<typeof studentApi>) => a.markAttempt('t-1'), 1],
  ['load practice questions (GET)', (a: ReturnType<typeof studentApi>) => a.practice('s-1'), 2],
  ['load answers to mark (GET)', (a: ReturnType<typeof studentApi>) => a.unmarkedAttempts(), 2],
])('%s', async (_name, run, expected) => {
  expect(await attemptsAfterOneDrop(run)).toBe(expected);
});

it('asks for the reminder forecast as a plain GET, retried once', async () => {
  expect(await attemptsAfterOneDrop((a) => a.forecast(['2026-12-01T18:00:00.000Z']))).toBe(2);
});

it("sends the phone's time zone with Home, so today and the streak follow the student's midnight", async () => {
  const urls: string[] = [];
  const fetchImpl = (async (url: string) => {
    urls.push(url);
    return { ok: true, status: 200, json: async () => ({}) } as Response;
  }) as unknown as typeof fetch;
  await studentApi(createApiClient({ baseUrl: 'https://api.test', appVersion: '1.0.0', platform: 'ios', store, fetchImpl })).home();
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  expect(zone).toBeTruthy();
  expect(new URL(urls[0]).searchParams.get('tz')).toBe(zone);
});
