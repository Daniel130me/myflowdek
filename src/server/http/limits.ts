import { NextResponse } from 'next/server';
import { rateLimit, retryAfterSeconds, type RateLimitConfig } from '@/lib/rate-limit';

/**
 * Apply a per-key rate limit in a route. Returns the 429 response to send
 * when the limit is reached, or null to carry on.
 */
export function limitOrNull(key: string, config: RateLimitConfig, message = 'Too many attempts. Please wait a minute and try again.'): Response | null {
  const result = rateLimit(key, config);
  if (result.allowed) return null;
  return NextResponse.json(
    { error: message },
    { status: 429, headers: { 'Retry-After': String(retryAfterSeconds(result.retryAfterMs ?? 0)) } },
  );
}
