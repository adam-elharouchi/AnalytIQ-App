/**
 * iOS keeps Keychain items when an app is deleted, so a reinstalled app
 * would open straight into the last student's account (D-074). This runs
 * before the session is restored and clears what a deleted install left.
 *
 * How it knows: iOS does delete the app's own files with it, the database
 * included. So a database with no tables means this install has never run.
 * An update keeps the files, and every version that could sign in and sync
 * (N5 on) made its tables in this same file as soon as a student was signed
 * in, so a student who updates is recognised without the `installed` table.
 *
 * The file name must stay the one in review/sqliteStore.ts. Look for a new
 * name and every student is signed out by the update that changes it.
 */
import * as SQLite from 'expo-sqlite';

import { clearPrefs } from '@/reminders/prefs';

import { secureTokenStore } from './tokenStore';

/** Never throws: if the phone cannot say, the student stays signed in. */
export async function clearAfterReinstall(): Promise<void> {
  try {
    const d = await SQLite.openDatabaseAsync('analytiq.db');
    const ranBefore = await d.getFirstAsync("SELECT name FROM sqlite_master WHERE type = 'table'");
    if (ranBefore) return;
    // Both or neither. Recorded but not cleared would leave the old account
    // open for good; cleared but not recorded would sign the student out
    // again at the next launch.
    await d.withTransactionAsync(async () => {
      await d.execAsync('CREATE TABLE installed (at INTEGER NOT NULL);');
      await secureTokenStore.clear();
      await clearPrefs();
    });
  } catch {
    // A session ends only on a definite "no", and an error is not one.
  }
}
