import { ApiError } from '@/api/client';

/**
 * What to show a student when something fails. The API's own messages are
 * already written for people ("Invalid email or password"), so they pass
 * through; anything else becomes a sentence that says what to do.
 */
export function messageFor(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.status === 429) return 'Too many tries in a row. Wait a few minutes, then try again.';
    return e.message;
  }
  return 'Something went wrong. Please try again.';
}

export const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());
