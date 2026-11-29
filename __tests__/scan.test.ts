import { createApiClient } from '@/api/client';
import type { TokenStore } from '@/auth/tokenStore';
import { draft } from '@/scan/draft';
import { LATE_CARD_POLLS, makingView, readingView, STALLED_MAKING, STALLED_READING } from '@/scan/progress';
import { MAX_PAGES, toHex, uploadScan, type UploadDeps } from '@/scan/upload';

const store: TokenStore = {
  getTokens: async () => ({ access: 'acc', refresh: 'ref' }),
  setTokens: async () => undefined,
  getUser: async () => null,
  setUser: async () => undefined,
  clear: async () => undefined,
};

const json = (status: number, body: unknown) =>
  ({ ok: status >= 200 && status < 300, status, json: async () => body }) as Response;

/** A fake API that behaves like the real routes and records what it saw. */
function fakeServer(over: { extract?: () => Response; upload?: () => Response } = {}) {
  const calls: { path: string; body: any }[] = [];
  const fetchImpl = (async (url: string, init: RequestInit) => {
    const path = url.replace('https://api.test', '');
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ path, body });
    if (path === '/api/v1/student/sources') return json(201, { id: 'src1' });
    if (path.endsWith('/upload-url'))
      return (over.upload ?? (() => json(200, {
        upload: { signedURL: `https://storage.test/${body.filename}` },
        storage_path: `student/u1/src1/${body.filename}`,
        content_type: 'image/jpeg',
      })))();
    if (path.endsWith('/pages')) return json(201, { id: `page-${body.page_no}`, page_no: body.page_no });
    if (path.endsWith('/extract')) return (over.extract ?? (() => json(202, { pages_queued: 2 })))();
    return json(404, {});
  }) as unknown as typeof fetch;
  const client = createApiClient({ baseUrl: 'https://api.test', appVersion: '1.0.0', platform: 'ios', store, fetchImpl });
  return { client, calls };
}

function fakeDeps() {
  const puts: string[] = [];
  const deps: UploadDeps = {
    prepare: async (uri) => ({ uri: `${uri}.small.jpg`, bytes: new Uint8Array([uri.length]) }),
    sha256: async (bytes) => `hash-${bytes[0]}`,
    put: async (url) => void puts.push(url),
  };
  return { deps, puts };
}

describe('sending a scan', () => {
  it('creates the source, then uploads and registers each page in order, then starts reading', async () => {
    const { client, calls } = fakeServer();
    const { deps, puts } = fakeDeps();
    const res = await uploadScan(client, deps, { title: '  Lecture 4 ', photoUris: ['a', 'bb'] });
    expect(res).toEqual({ sourceId: 'src1', pagesQueued: 2 });
    expect(calls.map((c) => c.path.replace('/api/v1/student', ''))).toEqual([
      '/sources',
      '/sources/src1/upload-url',
      '/sources/src1/pages',
      '/sources/src1/upload-url',
      '/sources/src1/pages',
      '/sources/src1/extract',
    ]);
    expect(calls[0].body).toEqual({ title: 'Lecture 4', mode: 'page', kind: 'photos' });
    expect(puts).toEqual(['https://storage.test/1_page.jpg', 'https://storage.test/2_page.jpg']);
  });

  it("registers each page with the hash of the exact bytes it uploaded, so repeats aren't paid for twice", async () => {
    const { client, calls } = fakeServer();
    const { deps } = fakeDeps();
    await uploadScan(client, deps, { title: null, photoUris: ['a', 'bb'] });
    const regs = calls.filter((c) => c.path.endsWith('/pages')).map((c) => c.body);
    expect(regs).toEqual([
      { storage_path: 'student/u1/src1/1_page.jpg', page_no: 1, image_hash: 'hash-1' },
      { storage_path: 'student/u1/src1/2_page.jpg', page_no: 2, image_hash: 'hash-2' },
    ]);
  });

  it('stops before registering a page whose upload failed, with a sentence that says what to do', async () => {
    const { client, calls } = fakeServer();
    const { deps } = fakeDeps();
    deps.put = async () => {
      throw new Error('PUT 500');
    };
    await expect(uploadScan(client, deps, { title: null, photoUris: ['a'] })).rejects.toThrow(
      "Page 1 didn't upload. Check your connection and try again.",
    );
    expect(calls.some((c) => c.path.endsWith('/pages'))).toBe(false);
    expect(calls.some((c) => c.path.endsWith('/extract'))).toBe(false);
  });

  it("passes the daily page limit's own message through", async () => {
    const { client } = fakeServer({
      extract: () => json(429, { error: 'That would be 35 pages today, over your daily limit of 30.', scope: 'daily' }),
    });
    const { deps } = fakeDeps();
    await expect(uploadScan(client, deps, { title: null, photoUris: ['a'] })).rejects.toThrow('over your daily limit of 30');
  });

  it('refuses more pages than the API accepts, before creating anything', async () => {
    const { client, calls } = fakeServer();
    const { deps } = fakeDeps();
    const many = Array.from({ length: MAX_PAGES + 1 }, (_, i) => `p${i}`);
    await expect(uploadScan(client, deps, { title: null, photoUris: many })).rejects.toThrow('more than 50 pages');
    expect(calls).toHaveLength(0);
  });

  it('turns a digest into lowercase hex', () => {
    expect(toHex(new Uint8Array([0, 15, 255]).buffer)).toBe('000fff');
  });
});

describe('the pages being collected', () => {
  beforeEach(() => draft.clear());
  it('stops at the page limit and says how many fit', () => {
    expect(draft.add(Array.from({ length: MAX_PAGES - 1 }, (_, i) => `u${i}`))).toBe(MAX_PAGES - 1);
    expect(draft.add(['x', 'y', 'z'])).toBe(1);
    expect(draft.get()).toHaveLength(MAX_PAGES);
  });
  it('removes the page asked for and no other', () => {
    draft.add(['a', 'b']);
    const [first] = draft.get();
    draft.remove(first.key);
    expect(draft.get().map((p) => p.uri)).toEqual(['b']);
  });
});

describe('what the reading screen shows', () => {
  const base = { source_status: 'extracting', pages_total: 4, pages_extracted: 1, job: { status: 'running', error: null } };
  it('counts pages while reading', () => {
    expect(readingView(base)).toEqual({ phase: 'reading', done: 1, total: 4 });
  });
  it('is finished when every page is read', () => {
    expect(readingView({ ...base, pages_extracted: 4 })).toEqual({ phase: 'read' });
  });
  it('offers Try again when the reading job never started (the four scans stuck since the outage)', () => {
    expect(readingView({ ...base, pages_extracted: 0, job: { status: 'queued', error: null, stalled: true } })).toEqual({
      phase: 'failed',
      reason: STALLED_READING,
    });
  });
  it('keeps waiting on a queued job that is not stalled, and on an older server that does not say', () => {
    expect(readingView({ ...base, job: { status: 'queued', error: null, stalled: false } }).phase).toBe('reading');
    expect(readingView({ ...base, job: { status: 'queued', error: null } }).phase).toBe('reading');
  });
  it("shows the job's reason when reading fails", () => {
    expect(readingView({ ...base, job: { status: 'failed', error: 'Page 2 was blank' } })).toEqual({
      phase: 'failed',
      reason: 'Page 2 was blank',
    });
  });
});

describe('what the card-making screen shows', () => {
  it('waits while the job runs', () => {
    expect(makingView({ status: 'running', items_generated: null, error: null }, 0).phase).toBe('making');
  });
  it('offers Try again when card-making never started', () => {
    expect(makingView({ status: 'queued', items_generated: null, error: null, stalled: true }, 0)).toEqual({
      phase: 'failed',
      reason: STALLED_MAKING,
    });
  });
  it('reports the cards made', () => {
    expect(makingView({ status: 'done', items_generated: 9, error: null }, 7)).toEqual({ phase: 'made', cards: 7 });
  });
  it('treats a finished job with no cards as something to fix, not an empty deck', () => {
    expect(makingView({ status: 'done', items_generated: 0, error: null }, 0, 0).phase).toBe('failed');
  });
  it('keeps waiting when the job says it made cards the deck does not show yet (the production bug)', () => {
    const done = { status: 'done', items_generated: 3, error: null };
    expect(makingView(done, 0, 0).phase).toBe('making');
    expect(makingView(done, 0, LATE_CARD_POLLS - 1).phase).toBe('making');
  });
  it('gives up after a few polls, rather than waiting forever for cards that never appear', () => {
    expect(makingView({ status: 'done', items_generated: 3, error: null }, 0, LATE_CARD_POLLS).phase).toBe('failed');
  });
});
