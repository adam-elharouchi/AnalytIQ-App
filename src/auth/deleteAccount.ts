/** Account deletion, as plain functions so the rules are tested off the phone. */
import { ApiError } from '@/api/client';
import { messageFor } from '@/lib/errors';

/** What the screen says when the server refuses. */
export function deleteErrorMessage(e: unknown): string {
  if (e instanceof ApiError) {
    // 403: a password was typed and it is wrong (not 401, D-049, so the
    // session survives the typo).
    if (e.status === 403) return "That password isn't right. Nothing was deleted.";
    // 400: no password, and the sign-in is more than 10 minutes old.
    if (e.status === 400) return "Type your password to confirm it's you. Nothing was deleted.";
  }
  return messageFor(e);
}

export type DeleteDeps = {
  deleteAccount: (password: string) => Promise<unknown>;
  wipe: () => Promise<void>;
  signOut: () => Promise<void>;
};

/**
 * Deletes on the server first, and only then wipes the phone and signs out.
 * A refusal leaves everything as it was, so the student can try again.
 */
export async function deleteAccount(deps: DeleteDeps, password: string): Promise<void> {
  await deps.deleteAccount(password);
  await deps.wipe();
  await deps.signOut();
}
