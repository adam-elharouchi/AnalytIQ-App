/**
 * The offline store on the phone: SQLite, so a rating made on a train
 * survives the app being closed before the signal comes back.
 *
 * Card text lives here, not in the Keychain: it is the student's own study
 * material, not a credential. It is cleared on sign-out so the next person
 * to sign in on this phone never sees it.
 *
 * auth/reinstall.ts reads this file's tables to tell an update from a
 * reinstall: renaming the file would sign every student out.
 */
import * as SQLite from 'expo-sqlite';

import type { Rating, ReviewCard } from '@/api/student';

import type { OfflineStore, PendingRating } from './offline';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

function db() {
  if (!dbPromise) {
    dbPromise = (async () => {
      const d = await SQLite.openDatabaseAsync('analytiq.db');
      await d.execAsync(`
        PRAGMA journal_mode = WAL;
        CREATE TABLE IF NOT EXISTS review_queue (
          position INTEGER PRIMARY KEY,
          card TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS pending_ratings (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          card_id TEXT NOT NULL,
          rating INTEGER NOT NULL,
          at INTEGER NOT NULL
        );
      `);
      return d;
    })();
  }
  return dbPromise;
}

export function sqliteOfflineStore(): OfflineStore {
  return {
    async saveQueue(cards) {
      const d = await db();
      await d.withTransactionAsync(async () => {
        await d.runAsync('DELETE FROM review_queue');
        for (let i = 0; i < cards.length; i++) {
          await d.runAsync('INSERT INTO review_queue (position, card) VALUES (?, ?)', [i, JSON.stringify(cards[i])]);
        }
      });
    },
    async loadQueue() {
      const d = await db();
      const rows = await d.getAllAsync<{ card: string }>('SELECT card FROM review_queue ORDER BY position');
      return rows.flatMap((r) => {
        try {
          return [JSON.parse(r.card) as ReviewCard];
        } catch {
          return [];
        }
      });
    },
    async addPending(cardId: string, rating: Rating, at: number) {
      const d = await db();
      await d.runAsync('INSERT INTO pending_ratings (card_id, rating, at) VALUES (?, ?, ?)', [cardId, rating, at]);
    },
    async listPending() {
      const d = await db();
      const rows = await d.getAllAsync<{ id: number; card_id: string; rating: number; at: number }>(
        'SELECT id, card_id, rating, at FROM pending_ratings ORDER BY id',
      );
      return rows.map<PendingRating>((r) => ({ id: r.id, cardId: r.card_id, rating: r.rating as Rating, at: r.at }));
    },
    async removePending(id: number) {
      const d = await db();
      await d.runAsync('DELETE FROM pending_ratings WHERE id = ?', [id]);
    },
    async clear() {
      const d = await db();
      await d.execAsync('DELETE FROM review_queue; DELETE FROM pending_ratings;');
    },
  };
}

/** The store the app uses. */
let shared: OfflineStore | null = null;
export function offlineStore(): OfflineStore {
  if (!shared) shared = sqliteOfflineStore();
  return shared;
}
