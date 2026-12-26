import { NextResponse } from 'next/server';
import { rejectUnauthorizedCron } from '@/server/cron/authorize';
import { dispatchDueCheckIns } from '@/server/check-ins/dispatch';

/**
 * POST /api/cron/check-ins — send morning check-ins that are due.
 *
 * The app already runs this itself every few minutes (src/instrumentation.ts),
 * so no external scheduler is needed. This endpoint exists for hosts that
 * prefer one; it is protected the same way as the other cron routes
 * (x-cron-secret, fail-closed in production). Running it extra times is
 * harmless: each person is nudged at most once a day.
 */
export async function POST(request: Request) {
  const refusal = rejectUnauthorizedCron(request, 'check-ins');
  if (refusal) return refusal;

  try {
    const result = await dispatchDueCheckIns();
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    console.error('[cron/check-ins] error:', error);
    return NextResponse.json({ error: 'Check-in dispatch failed' }, { status: 500 });
  }
}
