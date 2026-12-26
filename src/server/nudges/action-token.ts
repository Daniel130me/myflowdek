import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Signed, expiring tokens that let one person act on one item from a push
 * notification or an email without signing in first.
 *
 * Security model
 * - The token names the item (`kind` + `id`) and the ONLY person allowed to
 *   act on it (`userId`). The action itself is checked again server-side
 *   against the live record (still pending, still that person's), so a
 *   token never grants more than the in-app button would.
 * - HMAC-SHA256 with a key derived from NEXTAUTH_SECRET plus a purpose label,
 *   so a token from here can never be confused with a session or any other
 *   signed value. Comparison is constant-time.
 * - Tokens expire (NUDGE_TOKEN_TTL_MS). Replays are harmless: once the item
 *   is resolved, a second use is refused.
 * - The token never carries the decision. Email links open a confirmation
 *   page and the decision is POSTed, so link scanners that pre-open emails
 *   cannot approve anything.
 */

/**
 * What a nudge can act on. Extend this union when new nudge kinds are added.
 * - approval: `id` is an ApprovalRequest id
 * - checkin:  `id` is the person's local day (YYYY-MM-DD) the check-in is for
 */
export type NudgeKind = 'approval' | 'checkin';

export interface NudgeTokenPayload {
  kind: NudgeKind;
  /** Id of the item acted on (e.g. an ApprovalRequest id). */
  id: string;
  /** The only user the token is valid for. */
  userId: string;
  /** Expiry, milliseconds since the epoch. */
  exp: number;
}

/** A week: long enough for someone back from a weekend, short enough to age out. */
export const NUDGE_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/** Domain separation: keys derived for other purposes can never verify these tokens. */
const KEY_PURPOSE = 'swifter-manager:nudge-action:v1';
const NUDGE_KINDS: readonly NudgeKind[] = ['approval', 'checkin'];

function signingKey(secret: string): Buffer {
  return createHmac('sha256', secret).update(KEY_PURPOSE).digest();
}

function resolveSecret(secret: string | undefined): string {
  const value = secret ?? process.env.NEXTAUTH_SECRET;
  if (!value) throw new Error('NEXTAUTH_SECRET is required to sign nudge tokens');
  return value;
}

function sign(body: string, secret: string): string {
  return createHmac('sha256', signingKey(secret)).update(body).digest('base64url');
}

/** Create a token for `userId` to act on one item. */
export function createNudgeToken(
  input: Omit<NudgeTokenPayload, 'exp'>,
  options: { now?: number; ttlMs?: number; secret?: string } = {},
): string {
  const secret = resolveSecret(options.secret);
  const payload: NudgeTokenPayload = {
    ...input,
    exp: (options.now ?? Date.now()) + (options.ttlMs ?? NUDGE_TOKEN_TTL_MS),
  };
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${body}.${sign(body, secret)}`;
}

/**
 * Check a token's signature, shape and expiry. Returns the payload, or null
 * for anything tampered with, malformed or expired — callers answer every
 * null the same way so a probe learns nothing about why it failed.
 */
export function verifyNudgeToken(
  token: string,
  options: { now?: number; secret?: string } = {},
): NudgeTokenPayload | null {
  const secret = resolveSecret(options.secret);
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, signature] = parts;

  const expected = Buffer.from(sign(body, secret));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;

  let payload: unknown;
  try {
    payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  if (!payload || typeof payload !== 'object') return null;
  const { kind, id, userId, exp } = payload as Record<string, unknown>;
  if (!NUDGE_KINDS.includes(kind as NudgeKind)) return null;
  if (typeof id !== 'string' || !id || typeof userId !== 'string' || !userId) return null;
  if (typeof exp !== 'number' || exp <= (options.now ?? Date.now())) return null;
  return { kind: kind as NudgeKind, id, userId, exp };
}
