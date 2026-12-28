/**
 * Simple in-memory rate limiter.
 *
 * Uses a sliding-window bucket per key (typically an IP address). Suitable
 * for a single-server deployment; for multi-instance production, replace
 * the Map with Redis or a shared store.
 *
 * The limiter is intentionally simple — no external dependencies, no
 * background timers (expired entries are periodically evicted on access).
 */

interface Bucket {
  /** Timestamps of requests within the window. */
  hits: number[];
  expiresAt: number;
}

export interface RateLimitConfig {
  /** Maximum requests allowed within the window. */
  maxRequests: number;
  /** Window duration in milliseconds. */
  windowMs: number;
}

/** Default limits for auth + mutation endpoints. */
export const RATE_LIMITS = {
  register: { maxRequests: 5, windowMs: 60_000 }, // 5 per minute
  login: { maxRequests: 10, windowMs: 60_000 }, // 10 failed attempts per email per minute (window widens with backoff)
  loginIp: { maxRequests: 30, windowMs: 60_000 }, // 30 total attempts per IP per minute — caps credential-stuffing sweeps
  forgotPassword: { maxRequests: 3, windowMs: 60_000 }, // 3 per minute
  taskCreate: { maxRequests: 30, windowMs: 60_000 }, // 30 per minute
  commentCreate: { maxRequests: 20, windowMs: 60_000 }, // 20 per minute
  fileUpload: { maxRequests: 10, windowMs: 60_000 }, // 10 per minute
  bulkAction: { maxRequests: 10, windowMs: 60_000 }, // 10 per minute
  nudgeAction: { maxRequests: 20, windowMs: 60_000 }, // 20 per minute per IP — one-tap approve/reject links
  generalMutation: { maxRequests: 60, windowMs: 60_000 }, // 60 per minute (fallback)
  supportMessage: { maxRequests: 5, windowMs: 10 * 60_000 }, // 5 contact/feedback messages per 10 minutes per sender
  errorReport: { maxRequests: 20, windowMs: 60_000 }, // 20 browser error reports per minute per IP
  usagePing: { maxRequests: 60, windowMs: 60_000 }, // 60 usage pings per minute per person (one per area per day is normal)
  accountSecurity: { maxRequests: 5, windowMs: 60_000 }, // 5 per minute per person for password/code checks on sensitive account changes
  dataExport: { maxRequests: 3, windowMs: 60 * 60_000 }, // 3 data exports per hour per person (each reads a lot)
} as const;

const buckets = new Map<string, Bucket>();
const CLEANUP_INTERVAL_MS = 60_000;
let nextCleanupAt = 0;

/** Reclaim inactive keys without a background timer or per-request full scan. */
export function pruneExpiredRateLimits(now = Date.now()): { buckets: number; failures: number } {
  let removedBuckets = 0;
  let removedFailures = 0;
  for (const [key, bucket] of buckets) {
    if (bucket.expiresAt <= now) {
      buckets.delete(key);
      removedBuckets++;
    }
  }
  for (const [key, failure] of failureCounts) {
    if (failure.last + FAILURE_TTL_MS <= now) {
      failureCounts.delete(key);
      removedFailures++;
    }
  }
  return { buckets: removedBuckets, failures: removedFailures };
}

function maybePrune(now: number): void {
  if (now < nextCleanupAt) return;
  nextCleanupAt = now + CLEANUP_INTERVAL_MS;
  pruneExpiredRateLimits(now);
}

/**
 * Check whether a request from `key` should be allowed under the given config.
 * Returns `{ allowed: true }` or `{ allowed: false, retryAfterMs }`.
 *
 * Side-effecting: records the hit if allowed.
 */
export function rateLimit(key: string, config: RateLimitConfig): { allowed: boolean; retryAfterMs?: number } {
  const now = Date.now();
  maybePrune(now);
  const windowStart = now - config.windowMs;

  const existing = buckets.get(key);
  // Keep only hits within the sliding window.
  const hits = existing?.hits.filter((t) => t > windowStart) ?? [];

  if (hits.length >= config.maxRequests) {
    // Oldest hit in the window — caller must wait until it exits the window.
    const oldest = hits[0];
    const retryAfterMs = oldest + config.windowMs - now;
    return { allowed: false, retryAfterMs: Math.max(retryAfterMs, 0) };
  }

  // Record the hit.
  hits.push(now);
  buckets.set(key, { hits, expiresAt: now + config.windowMs });
  return { allowed: true };
}

/** Bucket used when no trustworthy client IP is available. */
const SHARED_CLIENT_ID = 'unknown';
let sharedBucketWarned = false;

/** Extract a client identifier from a Request (IP address, with fallback).
 *
 * `x-forwarded-for` is client-spoofable when the request did NOT come
 * through the platform's own proxy (audit Table 7.1). It is only honoured
 * when TRUST_PROXY=true is set by the deployment that terminates the
 * connection; otherwise callers share the conservative 'unknown' bucket.
 */
export function getClientId(request: Request): string {
  if (process.env.TRUST_PROXY === 'true') {
    const forwarded = request.headers.get('x-forwarded-for');
    if (forwarded) return forwarded.split(',')[0].trim();
  }
  const realIp = request.headers.get('x-real-ip');
  if (realIp) return realIp;
  warnSharedBucketOnce();
  return SHARED_CLIENT_ID;
}

/**
 * In production, falling back to the shared bucket means EVERY anonymous
 * visitor shares one limit (e.g. 5 sign-ups per minute site-wide). Log it
 * once so a missing TRUST_PROXY setting is visible in the host's logs.
 */
function warnSharedBucketOnce(): void {
  if (sharedBucketWarned || process.env.NODE_ENV !== 'production') return;
  sharedBucketWarned = true;
  console.warn(
    '[rate-limit] No client IP available (TRUST_PROXY is not "true" and no x-real-ip header). ' +
    'All anonymous requests share one rate-limit bucket. Set TRUST_PROXY=true when the app runs ' +
    "behind your host's proxy (Render, Northflank, Vercel).",
  );
}

/**
 * Progressive login backoff (audit Table 7.1: per-email limiter alone lets
 * an attacker keep a victim's bucket full forever).
 *
 * The email bucket only counts FAILED attempts and its window doubles for
 * every 5 consecutive failures (up to 16x). Successful sign-in clears the
 * count, so a legitimate user who simply got their password right is never
 * throttled by someone else's failures against their own IP budget.
 */
const FAILURE_TTL_MS = 15 * 60_000;
const failureCounts = new Map<string, { count: number; last: number }>();

function backoffMultiplier(count: number): number {
  return Math.min(2 ** Math.floor(count / 5), 16);
}

/** Record a failed auth attempt for `key`; returns the widened window in ms. */
export function recordAuthFailure(key: string, baseWindowMs: number): number {
  const now = Date.now();
  maybePrune(now);
  const prev = failureCounts.get(key);
  const count = prev && now - prev.last < FAILURE_TTL_MS ? prev.count + 1 : 1;
  failureCounts.set(key, { count, last: now });
  return baseWindowMs * backoffMultiplier(count);
}

/** Clear the failure streak for `key` (call on successful sign-in). */
export function clearAuthFailures(key: string): void {
  failureCounts.delete(key);
}

/** Current widened window for `key`, taking recent failures into account. */
export function authBackoffWindowMs(key: string, baseWindowMs: number): number {
  const prev = failureCounts.get(key);
  const active = prev && Date.now() - prev.last < FAILURE_TTL_MS;
  return baseWindowMs * (active ? backoffMultiplier(prev.count) : 1);
}

/** Convert a retryAfterMs value to seconds for the Retry-After header. */
export function retryAfterSeconds(ms: number): number {
  return Math.ceil(ms / 1000);
}

/**
 * Convenience: apply rate limiting to a mutation request. Returns null
 * if the request is allowed, or a Response (429) if rate-limited.
 *
 * Usage in a route:
 *   const rl = checkMutationLimit(request, RATE_LIMITS.taskCreate, 'task-create');
 *   if (rl) return rl;
 */
export function checkMutationLimit(
  request: Request,
  config: RateLimitConfig,
  keyPrefix: string,
): Response | null {
  const clientId = getClientId(request);
  const result = rateLimit(`${keyPrefix}:${clientId}`, config);
  if (!result.allowed) {
    return new Response(
      JSON.stringify({ error: 'Too many requests. Please slow down.' }),
      {
        status: 429,
        headers: {
          'Content-Type': 'application/json',
          'Retry-After': String(retryAfterSeconds(result.retryAfterMs ?? 0)),
        },
      },
    );
  }
  return null;
}
