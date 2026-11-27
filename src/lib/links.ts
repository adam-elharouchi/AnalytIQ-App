/**
 * The API's reset email points at the website's old page,
 * /reset-password.html (blueprints/auth.py). The app's screen is
 * /reset-password. The query string is kept.
 */
export function rewriteIncomingPath(path: string): string {
  return path.replace(/\/reset-password\.html(?=[?#]|$)/, '/reset-password');
}
