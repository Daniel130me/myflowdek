import { NextResponse } from 'next/server';
import {
  authErrorResponse,
  requireAuthenticatedUser,
} from '@/server/auth/authorization';
import { updateProjectDocumentContentSchema } from '@/server/documents/schemas';
import { getFileContent, updateFileContent } from '@/server/files/file-content.service';
import { requireFileAccess } from '@/server/files/file-access';

/** Project member who may see this file (restricted files included); throws 404 otherwise. */
function authorizeFile(userId: string, fileId: string) {
  return requireFileAccess(userId, fileId);
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ fileId: string }> },
) {
  try {
    const user = await requireAuthenticatedUser();
    const { fileId } = await params;
    const authorization = await authorizeFile(user.id, fileId);

    const result = await getFileContent(fileId, user.id, authorization.membership.role);
    return NextResponse.json({ content: result.content, canEdit: result.canEdit });
  } catch (error) {
    return authErrorResponse(error);
  }
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ fileId: string }> },
) {
  try {
    const user = await requireAuthenticatedUser();
    const { fileId } = await params;
    const authorization = await authorizeFile(user.id, fileId);

    const parsed = updateProjectDocumentContentSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid input' },
        { status: 400 },
      );
    }

    const result = await updateFileContent(
      fileId,
      user.id,
      authorization.membership.role,
      parsed.data,
    );
    return NextResponse.json({ content: result.content, canEdit: true });
  } catch (error) {
    return authErrorResponse(error);
  }
}
