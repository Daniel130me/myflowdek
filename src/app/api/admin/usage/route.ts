import { NextResponse } from 'next/server';
import { requireSuperAdmin } from '@/server/auth/authorization';
import { apiError } from '@/server/http/responses';
import { usageSummary } from '@/server/usage/usage.service';

/** GET /api/admin/usage — active people and the most-used areas. SUPER_ADMIN only. */
export async function GET() {
  try {
    await requireSuperAdmin();
    return NextResponse.json(await usageSummary());
  } catch (error) {
    return apiError(error, 'GET /api/admin/usage');
  }
}
