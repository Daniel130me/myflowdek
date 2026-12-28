/**
 * An in-app path that is safe to store or show: it must start with a single
 * "/", and the query string and hash are dropped, because links such as
 * /reset-password?token=… carry secrets there.
 */

/** Longest path kept; real app paths are far shorter. */
export const MAX_SAFE_PATH_LENGTH = 300;

export function toSafePath(raw: unknown, maxLength = MAX_SAFE_PATH_LENGTH): string | null {
  if (typeof raw !== 'string') return null;
  const path = raw.trim().split(/[?#]/, 1)[0];
  // "//host" is a protocol-relative URL, not a path; backslashes can act like one too.
  if (!path.startsWith('/') || path.startsWith('//') || path.includes('\\')) return null;
  // Control characters have no place in a path and would garble logs and emails.
  if (/[\u0000-\u001f\u007f]/.test(path)) return null;
  return path.slice(0, maxLength);
}
