/**
 * Saved copies of what the student last saw (the Decks list, each deck), in
 * the same SQLite file as the review queue. Their own study material, not a
 * credential; cleared on sign-out like the review queue.
 */
import * as SQLite from 'expo-sqlite';

import type { Cache } from './fallback';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

function db() {
  if (!dbPromise) {
    dbPromise = (async () => {
      const d = await SQLite.openDatabaseAsync('analytiq.db');
      await d.execAsync('CREATE TABLE IF NOT EXISTS saved (key TEXT PRIMARY KEY, value TEXT NOT NULL, at INTEGER NOT NULL);');
      return d;
    })();
  }
  return dbPromise;
}

export const offlineCache: Cache = {
  async load<T>(key: string) {
    const d = await db();
    const row = await d.getFirstAsync<{ value: string }>('SELECT value FROM saved WHERE key = ?', [key]);
    if (!row) return null;
    try {
      return JSON.parse(row.value) as T;
    } catch {
      return null;
    }
  },
  async save(key, value) {
    const d = await db();
    await d.runAsync('INSERT OR REPLACE INTO saved (key, value, at) VALUES (?, ?, ?)', [key, JSON.stringify(value), Date.now()]);
  },
};

export async function clearOfflineCache(): Promise<void> {
  const d = await db();
  await d.execAsync('DELETE FROM saved;');
}
