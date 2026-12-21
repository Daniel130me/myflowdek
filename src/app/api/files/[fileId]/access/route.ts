import { NextResponse } from 'next/server';

import { authErrorResponse, requireAuthenticatedUser } from '@/server/auth/authorization';
import { getFileAccess, updateFileAccess, updateFileAccessSchema } from '@/server/files/file-access';

/**
 * GET /api/files/:fileId/access — who can see this file.
 * Any project member who can see the file may read it; `canManage` says
 * whether they may change it.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ fileId: string }> },
) {
  try {
    const user = await requireAuthenticatedUser();
    const { fileId } = await params;
    return NextResponse.json(await getFileAccess(user.id, fileId));
  } catch (error) {
    return authErrorResponse(error);
  }
}

/**
 * PUT /api/files/:fileId/access — set visibility to the whole project or to
 * chosen members. Only the uploader or a project owner/admin.
 */
export async function PUT(
  request: Request,
  { params }: { params: Promise<{ fileId: string }> },
) {
  try {
    const user = await requireAuthenticatedUser();
    const { fileId } = await params;
    const parsed = updateFileAccessSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Invalid input' }, { status: 400 });
    }
    return NextResponse.json(await updateFileAccess(user.id, fileId, parsed.data));
  } catch (error) {
    return authErrorResponse(error);
  }
}
