import { NextResponse } from 'next/server';
import { requireSuperAdmin } from '@/server/auth/authorization';
import { apiError, validationError } from '@/server/http/responses';
import { setSupportMessageStatus, updateSupportMessageSchema } from '@/server/support/support-message.service';

/** PATCH /api/admin/support/:messageId — mark handled or reopen. SUPER_ADMIN only. */
export async function PATCH(request: Request, { params }: { params: Promise<{ messageId: string }> }) {
  try {
    await requireSuperAdmin();
    const parsed = updateSupportMessageSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return validationError(parsed.error);
    await setSupportMessageStatus((await params).messageId, parsed.data.status);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiError(error, 'PATCH /api/admin/support/:messageId');
  }
}
