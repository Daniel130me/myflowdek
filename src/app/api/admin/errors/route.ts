import { NextResponse } from 'next/server';
import { requireSuperAdmin } from '@/server/auth/authorization';
import { apiError } from '@/server/http/responses';
import { listErrorReports } from '@/server/errors/error-report.service';

/** GET /api/admin/errors?state=open|resolved — grouped error reports. SUPER_ADMIN only. */
export async function GET(request: Request) {
  try {
    await requireSuperAdmin();
    const state = new URL(request.url).searchParams.get('state') === 'resolved' ? 'resolved' : 'open';
    return NextResponse.json({ reports: await listErrorReports(state) });
  } catch (error) {
    return apiError(error, 'GET /api/admin/errors');
  }
}
