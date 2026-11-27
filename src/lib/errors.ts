import { ApiError } from '@/api/client';

/**
 * What to show a student when something fails. The API's own messages are
 * already written for people ("Invalid email or password"), so they pass
 * through; anything else becomes a sentence that says what to do.
 */
export function messageFor(e: unknown): string {
  if (e instanceof ApiError) {
    // A daily limit's 429 carries a scope and a sentence written for the
    // student ("That's your 30 questions for today…"): show it. Only the bare
    // rate limiter's 429 ("10 per 1 minute") gets the generic wording.
    if (e.status === 429 && !e.code) return 'Too many tries in a row. Wait a few minutes, then try again.';
    return e.message;
  }
  return 'Something went wrong. Please try again.';
}

export const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());
