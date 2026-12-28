import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getClientId, rateLimit, RATE_LIMITS } from '@/lib/rate-limit';
import { recordError } from '@/server/errors/error-report.service';

/**
 * POST /api/errors — a crash seen in someone's browser (an error screen).
 *
 * Open to signed-out visitors too, so it is rate-limited per IP and the body
 * size is capped. The service scrubs emails and tokens and keeps only the
 * path, never the query string. Always answers 204: a reporting problem must
 * never show up as a second error on the person's screen.
 */

/** Generous for a message plus a stack, small enough to refuse junk. */
const MAX_BODY_BYTES = 20_000;

const clientErrorSchema = z.object({
  message: z.string().min(1).max(2000),
  stack: z.string().max(10_000).optional(),
  path: z.string().max(2000).optional(),
});

const NO_CONTENT = () => new NextResponse(null, { status: 204 });

export async function POST(request: Request) {
  const length = Number(request.headers.get('content-length') ?? 0);
  if (length > MAX_BODY_BYTES) return NO_CONTENT();
  if (!rateLimit(`error-report:${getClientId(request)}`, RATE_LIMITS.errorReport).allowed) return NO_CONTENT();

  const text = await request.text().catch(() => '');
  if (text.length > MAX_BODY_BYTES) return NO_CONTENT();
  let body: unknown = null;
  try {
    body = JSON.parse(text);
  } catch {
    return NO_CONTENT();
  }
  const parsed = clientErrorSchema.safeParse(body);
  if (parsed.success) await recordError({ source: 'CLIENT', ...parsed.data });
  return NO_CONTENT();
}
