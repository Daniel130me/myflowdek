/**
 * Post-login redirect helpers.
 *
 * A `?redirect=` value comes from the URL, so anyone can craft it. We only
 * follow it when it resolves to a path on our own origin; everything else
 * falls back to the default destination. Resolving with the URL parser
 * (instead of prefix checks) covers the tricks browsers normalise for us:
 * `//evil.com`, `/\evil.com`, `/%5Cevil.com`, tabs/newlines inside the
 * scheme, `javascript:` and so on.
 */

/** Placeholder origin used only to resolve relative paths; never navigated to. */
const RESOLUTION_ORIGIN = 'https://redirect-check.invalid';

/** Query parameter that carries the post-login destination. */
export const REDIRECT_PARAM = 'redirect';

/** Paths that must never be a post-login destination (they would loop). */
const BLOCKED_PREFIXES = ['/login', '/onboarding', '/api/'];

/**
 * Returns a same-origin path (pathname + search + hash) when `target` is a
 * safe in-app destination, otherwise `null`.
 */
export function toSafeRedirect(target: string | null | undefined): string | null {
  if (!target) return null;
  // Only relative paths are accepted; backslashes and control characters are
  // rejected outright because browsers treat `\` like `/` in URLs.
  if (!target.startsWith('/') || /[\\\u0000-\u001f\u007f]/.test(target)) return null;

  let resolved: URL;
  try {
    resolved = new URL(target, RESOLUTION_ORIGIN);
  } catch {
    return null;
  }
  if (resolved.origin !== RESOLUTION_ORIGIN) return null;

  const path = `${resolved.pathname}${resolved.search}${resolved.hash}`;
  if (BLOCKED_PREFIXES.some(prefix => resolved.pathname === prefix || resolved.pathname.startsWith(prefix.endsWith('/') ? prefix : `${prefix}/`))) {
    return null;
  }
  return path;
}

/**
 * Appends `?redirect=<target>` to an auth page (login, onboarding) so the
 * user is brought back to `target` afterwards. Unsafe targets and the root
 * path are dropped, leaving the plain auth path.
 */
export function withRedirectParam(authPath: string, target: string | null | undefined): string {
  const safe = toSafeRedirect(target);
  if (!safe || safe === '/') return authPath;
  return `${authPath}?${REDIRECT_PARAM}=${encodeURIComponent(safe)}`;
}

/** Reads and validates the redirect param from a query string (e.g. `window.location.search`). */
export function readRedirectParam(search: string): string | null {
  return toSafeRedirect(new URLSearchParams(search).get(REDIRECT_PARAM));
}
