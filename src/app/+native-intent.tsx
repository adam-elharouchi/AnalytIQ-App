/**
 * Rewrites incoming links before the router sees them. Runs outside the
 * app's React tree, so it knows nothing about who is signed in — it only
 * fixes paths.
 */
import { rewriteIncomingPath } from '@/lib/links';

export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  return rewriteIncomingPath(path);
}
