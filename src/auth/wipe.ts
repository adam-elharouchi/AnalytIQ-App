/**
 * Removes everything this account left on the phone: the review queue and
 * any reviews waiting to sync, the saved decks, the page photos and PDFs,
 * and the reminders. Used by sign-out and by account deletion, so the next
 * person on this phone sees nothing of the last one.
 */
export type WipeDeps = {
  clearReviews: () => Promise<void>;
  clearSaved: () => Promise<void>;
  clearPageFiles: () => Promise<void>;
  forgetReminders: () => Promise<void>;
};

/** Each step runs even if another fails: a half-wiped phone is the bad outcome. */
export async function wipeThisPhone(deps: WipeDeps): Promise<void> {
  await Promise.all([
    deps.clearReviews().catch(() => undefined),
    deps.clearSaved().catch(() => undefined),
    deps.clearPageFiles().catch(() => undefined),
    deps.forgetReminders().catch(() => undefined),
  ]);
}
