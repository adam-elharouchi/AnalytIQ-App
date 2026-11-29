import { createApiClient } from '@/api/client';
import type { SolveStatus } from '@/api/student';
import type { TokenStore } from '@/auth/tokenStore';
import { uploadScan, type UploadDeps } from '@/scan/upload';
import { badge, prettyExpr, problemText, SOLVE_MAX_POLLS, solveView, stepResult } from '@/solve/view';

const seen = (s: string) => s.replace(/⁠/g, '');
const status = (over: Partial<SolveStatus>): SolveStatus => ({
  status: 'running', error: null, solution_id: null, verified: null, steps_verified: null, steps_total: null, ...over,
});

describe('the problem screen while solving', () => {
  it('opens the solution once there is one', () => {
    expect(solveView(status({ status: 'done', solution_id: 'sol1' }), 3)).toEqual({ phase: 'solved', solutionId: 'sol1' });
  });
  it('keeps waiting when the job says done but the solution is not visible yet (the D-062 race)', () => {
    expect(solveView(status({ status: 'done' }), 3).phase).toBe('solving');
  });
  it("shows the job's reason when it failed", () => {
    expect(solveView(status({ status: 'failed', error: 'The photo is too blurry to read.' }), 1)).toEqual({
      phase: 'failed',
      reason: 'The photo is too blurry to read.',
    });
  });
  it('offers Try again when the solve job was queued and never reached a worker', () => {
    expect(solveView(status({ status: 'queued', stalled: true }), 1).phase).toBe('failed');
  });
  it('offers to solve a problem whose solve never started', () => {
    expect(solveView(status({ status: 'none' }), 0).phase).toBe('not_started');
  });
  it('stops waiting after about two minutes and says so, instead of spinning forever', () => {
    expect(solveView(status({}), SOLVE_MAX_POLLS - 1).phase).toBe('solving');
    expect(solveView(status({}), SOLVE_MAX_POLLS).phase).toBe('slow');
  });
});

describe('how much of a solution was checked', () => {
  const s = { verified: true, mismatch: false, steps_total: 3, steps_verified: 3 };
  it('says every step was checked only when it was', () => {
    expect(badge(s)).toEqual({ tone: 'success', label: 'Every step checked', detail: '3 of 3 steps computed' });
  });
  it('says the AI was corrected when the engine disagreed with it', () => {
    expect(badge({ ...s, mismatch: true }).label).toBe('Checked · AI corrected');
  });
  it('warns when a step could not be computed', () => {
    expect(badge({ ...s, verified: false, steps_verified: 2 })).toEqual({ tone: 'warning', label: 'Not fully checked', detail: '2 of 3 steps computed' });
    expect(badge({ verified: false, mismatch: false, steps_total: 0, steps_verified: 0 }).detail).toBe('No step could be computed');
  });
});

describe('maths from the engine, readable', () => {
  it("turns SymPy's plain text into symbols", () => {
    expect(prettyExpr('2*x**3')).toBe('2 · x³');
    expect(prettyExpr('x**(n + 1)')).toBe('xⁿ⁺¹');
    expect(prettyExpr('x**(a/b)')).toBe('x^(a/b)');
    expect(prettyExpr('sqrt(x) - 1')).toBe('√(x) − 1');
  });
  it("prefers SymPy's own LaTeX for a checked step, and shows nothing for an unchecked one", () => {
    const step = { explain: 'Differentiate', expression: 'diff(x**2, x)', result: '2*x', latex: '2 x', verified: true };
    expect(stepResult(step)).toBe('2 x');
    expect(stepResult({ ...step, latex: null })).toBe('2 · x');
    expect(stepResult({ ...step, verified: false })).toBeNull();
  });
  it('converts the stored problem, bare LaTeX or delimited, and leaves plain words alone', () => {
    expect(seen(problemText('\\frac{d}{dx} x^2'))).toBe('d/dx x²');
    expect(seen(problemText("Find $f'(x)$ if f(x) = x^2"))).toBe("Find f′(x) if f(x) = x^2");
    expect(problemText("What's the area of the triangle?")).toBe("What's the area of the triangle?");
  });
});

describe('sending a problem', () => {
  const store: TokenStore = {
    getTokens: async () => ({ access: 'a', refresh: 'r' }),
    setTokens: async () => undefined,
    getUser: async () => null,
    setUser: async () => undefined,
    clear: async () => undefined,
  };
  const deps: UploadDeps = {
    prepare: async (uri) => ({ uri, bytes: new Uint8Array([1]) }),
    sha256: async () => 'h',
    put: async () => undefined,
  };
  function server() {
    const calls: { path: string; body: any }[] = [];
    const fetchImpl = (async (url: string, init: RequestInit) => {
      const path = url.replace('https://api.test/api/v1/student', '');
      const body = init.body ? JSON.parse(String(init.body)) : undefined;
      calls.push({ path, body });
      const ok = (b: unknown, status = 200) => ({ ok: true, status, json: async () => b }) as Response;
      if (path === '/sources') return ok({ id: 'p1' }, 201);
      if (path.endsWith('/upload-url')) return ok({ upload: { signedURL: 'https://s' }, storage_path: 'x', content_type: 'image/jpeg' });
      return ok({ job_id: 'j' }, 202);
    }) as unknown as typeof fetch;
    return { client: createApiClient({ baseUrl: 'https://api.test', appVersion: '1', platform: 'ios', store, fetchImpl }), calls };
  }

  it('creates a problem source and asks for a solution, not for cards', async () => {
    const { client, calls } = server();
    await uploadScan(client, deps, { title: null, photoUris: ['a'], mode: 'problem' });
    expect(calls[0].body.mode).toBe('problem');
    expect(calls.map((c) => c.path)).toEqual(['/sources', '/sources/p1/upload-url', '/sources/p1/pages', '/sources/p1/solve']);
  });
  it('refuses more than one photo before creating anything', async () => {
    const { client, calls } = server();
    await expect(uploadScan(client, deps, { title: null, photoUris: ['a', 'b'], mode: 'problem' })).rejects.toThrow('one photo');
    expect(calls).toHaveLength(0);
  });
});

