import { NextResponse } from 'next/server';
import { processDueDateAutomations } from '@/server/automations/execution-engine';
import { rejectUnauthorizedCron } from '@/server/cron/authorize';

/**
 * POST /api/cron/automations
 *
 * Runs time-based automation rules ("due date approaching"). Other
 * triggers fire when a task changes, but nothing ever ran these rules, so
 * they silently never fired. Call hourly from a scheduler with the
 * `x-cron-secret` header (see DEPLOY.md, "Scheduled jobs").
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
