/**
 * Deleting the app and installing it again must open the sign-in screen;
 * updating it must not (D-074).
 *
 * The two places are kept the way iOS keeps them: a real folder for the
 * app's own files, with real SQLite in it, and a Keychain that outlives it.
 */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const mockKeychain = new Map<string, string>();
let mockKeychainStuck = false;
let mockAppFiles: string;
let mockDatabaseError: { on: 'open' | 'write'; message: string } | null = null;

jest.mock('expo-secure-store', () => ({
  getItemAsync: async (k: string) => mockKeychain.get(k) ?? null,
  setItemAsync: async (k: string, v: string) => void mockKeychain.set(k, v),
  deleteItemAsync: async (k: string) => {
    if (mockKeychainStuck) throw new Error('keychain error');
    mockKeychain.delete(k);
  },
}));

jest.mock('expo-sqlite', () => {
  const { DatabaseSync } = jest.requireActual('node:sqlite');
  const { join: at } = jest.requireActual('node:path');
  return {
    openDatabaseAsync: async (name: string) => {
      if (mockDatabaseError?.on === 'open') throw new Error(mockDatabaseError.message);
      const d = new DatabaseSync(at(mockAppFiles, name));
      const execAsync = async (sql: string) => {
        if (mockDatabaseError?.on === 'write' && sql.includes('CREATE')) throw new Error(mockDatabaseError.message);
        d.exec(sql);
      };
      return {
        execAsync,
        getFirstAsync: async (sql: string, p: unknown[] = []) => d.prepare(sql).get(...p) ?? null,
        getAllAsync: async (sql: string, p: unknown[] = []) => d.prepare(sql).all(...p),
        withTransactionAsync: async (task: () => Promise<void>) => {
          await execAsync('BEGIN');
          try {
            await task();
            await execAsync('COMMIT');
          } catch (e) {
            await execAsync('ROLLBACK');
            throw e;
          }
        },
      };
    },
  };
});

const SAM = { id: 'u1', name: 'Sam', email: 's@u.edu', role: 'student' };

/** The app's modules, loaded afresh: nothing is remembered between launches. */
function startApp() {
  jest.resetModules();
  return {
    ...(jest.requireActual('@/auth/reinstall') as typeof import('@/auth/reinstall')),
    ...(jest.requireActual('@/auth/tokenStore') as typeof import('@/auth/tokenStore')),
    ...(jest.requireActual('@/review/sqliteStore') as typeof import('@/review/sqliteStore')),
    ...(jest.requireActual('@/reminders/prefs') as typeof import('@/reminders/prefs')),
  };
}
async function signIn({ secureTokenStore, savePrefs }: ReturnType<typeof startApp>) {
  await secureTokenStore.setTokens({ access: 'a', refresh: 'r' });
  await secureTokenStore.setUser(SAM);
  await savePrefs({ enabled: true, time: { hour: 8, minute: 0 }, offered: true });
}
/** Opens the app as it is now, and says who is signed in. */
async function launch() {
  const app = startApp();
  await app.clearAfterReinstall();
  return (await app.secureTokenStore.getTokens()) ? await app.secureTokenStore.getUser() : null;
}
/** A signed-in launch of a version from before this check existed. */
async function launchOldVersion() {
  const app = startApp();
  await signIn(app);
  // What the foreground sync does as soon as a student is signed in.
  await app.offlineStore().listPending();
}
const newInstall = () => (mockAppFiles = mkdtempSync(join(tmpdir(), 'analytiq-')));
/** iOS deletes the app's files and leaves the Keychain. */
const deleteApp = () => rmSync(mockAppFiles, { recursive: true, force: true });

beforeEach(() => {
  mockKeychain.clear();
  mockKeychainStuck = false;
  mockDatabaseError = null;
  newInstall();
});
afterEach(deleteApp);

it('a reinstall starts signed out, with nothing of the last student in the Keychain', async () => {
  await launchOldVersion();
  deleteApp();
  newInstall();
  expect(mockKeychain.size).toBe(4); // The problem: both tokens, the user and the reminders are still here.
  expect(await launch()).toBeNull();
  expect([...mockKeychain.keys()]).toEqual([]);
});

it('opening the app again keeps the student signed in', async () => {
  expect(await launch()).toBeNull();
  await signIn(startApp());
  expect(await launch()).toEqual(SAM);
  expect(await launch()).toEqual(SAM);
  expect(mockKeychain.size).toBe(4);
});

it('updating from a version without this check keeps the student signed in', async () => {
  await launchOldVersion();
  expect(await launch()).toEqual(SAM);
  expect(await launch()).toEqual(SAM);
  expect(mockKeychain.size).toBe(4);
});

it('deleting the app a second time is noticed too', async () => {
  await launch();
  await signIn(startApp());
  deleteApp();
  newInstall();
  expect(await launch()).toBeNull();
});

it('a database that will not open signs nobody out', async () => {
  await launchOldVersion();
  mockDatabaseError = { on: 'open', message: 'unable to open database file' };
  expect(await launch()).toEqual(SAM);
});

it('a damaged database signs nobody out', async () => {
  await signIn(startApp());
  writeFileSync(join(mockAppFiles, 'analytiq.db'), 'not a database '.repeat(100));
  expect(await launch()).toEqual(SAM);
});

it('clears nothing when it cannot record that it did, or the next launch would sign the student out again', async () => {
  await signIn(startApp());
  mockDatabaseError = { on: 'write', message: 'database or disk is full' };
  expect(await launch()).toEqual(SAM);
  expect(mockKeychain.size).toBe(4);
});

it('records nothing when the Keychain would not clear, so the next launch tries again', async () => {
  await signIn(startApp());
  mockKeychainStuck = true;
  await launch();
  mockKeychainStuck = false;
  expect(await launch()).toBeNull();
});
