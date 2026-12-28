import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireSuperAdmin } from '@/server/auth/authorization';
import { apiError, validationError } from '@/server/http/responses';
import { setErrorReportResolved } from '@/server/errors/error-report.service';

const updateSchema = z.object({ resolved: z.boolean() });

/** PATCH /api/admin/errors/:reportId — mark fixed or reopen. SUPER_ADMIN only. */
export async function PATCH(request: Request, { params }: { params: Promise<{ reportId: string }> }) {
  try {
    await requireSuperAdmin();
    const parsed = updateSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return validationError(parsed.error);
    await setErrorReportResolved((await params).reportId, parsed.data.resolved);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiError(error, 'PATCH /api/admin/errors/:reportId');
  }
}
