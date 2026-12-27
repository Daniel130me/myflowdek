import { NextResponse } from 'next/server';
import { processDueDateAutomations } from '@/server/automations/execution-engine';
import { rejectUnauthorizedCron } from '@/server/cron/authorize';

/**
 * POST /api/cron/automations
 *
 * Runs time-based automation rules ("due date approaching"). Other
 * triggers fire when a task changes, but nothing ever ran these rules, so
 * they silently never fired. The app's own scheduler runs this once a
 * day (src/server/scheduler/jobs.ts). This endpoint is for hosts that use an
 * external scheduler instead: call it ONCE A DAY with the `x-cron-secret`
 * header (see DEPLOY.md, "Scheduled jobs").
 */
export async function POST(request: Request) {
  const refusal = rejectUnauthorizedCron(request, 'automations');
  if (refusal) return refusal;

  try {
    const executed = await processDueDateAutomations();
    return NextResponse.json({ ok: true, executed });
  } catch (error) {
    console.error('[cron/automations] error:', error);
    return NextResponse.json({ error: 'Automation processing failed' }, { status: 500 });
  }
}
