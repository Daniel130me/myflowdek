import { NextResponse } from 'next/server';
import { requireSuperAdmin } from '@/server/auth/authorization';
import { apiError } from '@/server/http/responses';
import { listSupportMessages } from '@/server/support/support-message.service';

/** GET /api/admin/support?status=NEW|RESOLVED — contact messages and feedback. SUPER_ADMIN only. */
export async function GET(request: Request) {
  try {
    await requireSuperAdmin();
    const status = new URL(request.url).searchParams.get('status') === 'RESOLVED' ? 'RESOLVED' : 'NEW';
    return NextResponse.json({ messages: await listSupportMessages(status) });
  } catch (error) {
    return apiError(error, 'GET /api/admin/support');
  }
}
