/**
 * Mirrors `parse_version` in the API (blueprints/mobile.py): '1.4' and
 * '1.4.0' compare equal, and anything that is not a plain dotted version is
 * null. Kept identical so the app and the server agree on what "too old" is.
 */
export type Version = readonly [number, number, number];

export function parseVersion(value: string | null | undefined): Version | null {
  const v = (value ?? '').trim();
  if (!/^\d+(\.\d+){0,2}$/.test(v)) return null;
  const parts = v.split('.').map(Number);
  while (parts.length < 3) parts.push(0);
  return [parts[0], parts[1], parts[2]];
}

/**
 * True only when both parse and `current` is strictly older. An unparseable
 * value never blocks: refusing a build over a typo would lock students out
 * with no way to fix it from the server, which is the API's rule too.
 */
export function isBelowMinimum(current: string | null | undefined, minimum: string | null | undefined): boolean {
  const c = parseVersion(current);
  const m = parseVersion(minimum);
  if (!c || !m) return false;
  for (let i = 0; i < 3; i++) {
    if (c[i] !== m[i]) return c[i] < m[i];
  }
  return false;
}
