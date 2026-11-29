import { ApiError } from '@/api/client';
import { withOfflineFallback, type Cache } from '@/offline/fallback';
import { cameForward, syncOnForeground } from '@/sync/foreground';

function memoryCache(start: Record<string, unknown> = {}) {
  const data = { ...start };
  const cache: Cache = {
    load: async <T,>(k: string) => (k in data ? (data[k] as T) : null),
    save: async (k, v) => void (data[k] = v),
  };
  return { cache, data };
}

describe('the copy saved on the phone', () => {
  it('saves what it fetched, so it is there next time the phone is offline', async () => {
    const { cache, data } = memoryCache();
    expect(await withOfflineFallback('sources', async () => ({ n: 1 }), cache)).toEqual({ data: { n: 1 }, offline: false });
    expect(data.sources).toEqual({ n: 1 });
  });
  it('shows the saved copy, marked offline, when there is no connection', async () => {
    const { cache } = memoryCache({ sources: { n: 1 } });
    const r = await withOfflineFallback('sources', () => Promise.reject(new ApiError("You're offline", 0, 'network')), cache);
    expect(r).toEqual({ data: { n: 1 }, offline: true });
  });
  it('never covers a refusal (a deleted deck) with an old copy', async () => {
    const { cache } = memoryCache({ 'deck:1': { n: 1 } });
    await expect(withOfflineFallback('deck:1', () => Promise.reject(new ApiError('Source not found', 404)), cache)).rejects.toThrow(
      'Source not found',
    );
  });
  it('reports offline with nothing saved as the error it is', async () => {
    const { cache } = memoryCache();
    await expect(withOfflineFallback('x', () => Promise.reject(new ApiError("You're offline", 0, 'network')), cache)).rejects.toThrow(
      "You're offline",
    );
  });
});

describe('coming back to the app', () => {
  it('sends offline reviews before re-planning reminders, so the counts include them', async () => {
    const order: string[] = [];
    await syncOnForeground({
      flush: async () => void order.push('flush'),
      refreshReminders: async () => void order.push('reminders'),
    });
    expect(order).toEqual(['flush', 'reminders']);
  });
  it('still re-plans reminders when sending reviews fails', async () => {
    const refresh = jest.fn(async () => undefined);
    await syncOnForeground({ flush: () => Promise.reject(new Error('down')), refreshReminders: refresh });
    expect(refresh).toHaveBeenCalled();
  });
  it('counts a return from the background, not a glance at the notification centre', () => {
    expect(cameForward('background', 'active')).toBe(true);
    expect(cameForward('inactive', 'active')).toBe(false);
  });
});
