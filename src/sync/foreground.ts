/**
 * What happens each time the app comes back to the screen (and on launch):
 * reviews made offline are sent, then reminders are re-planned against the
 * new due counts. iOS background refresh runs when iOS decides, if at all,
 * so this is the dependable moment (D-069).
 */
export type SyncDeps = {
  flush: () => Promise<unknown>;
  refreshReminders: () => Promise<void>;
};

/** Never throws; the order matters, so reminders count the flushed reviews. */
export async function syncOnForeground(deps: SyncDeps): Promise<void> {
  await deps.flush().catch(() => undefined);
  await deps.refreshReminders().catch(() => undefined);
}

/**
 * True when the app has just come to the foreground. iOS passes through
 * 'inactive' (e.g. the notification centre), which is not a return.
 */
export const cameForward = (prev: string, next: string) => next === 'active' && prev === 'background';
