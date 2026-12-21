import { NextResponse } from 'next/server';
import { authErrorResponse, requireAuthenticatedUser, requireProjectCapability } from '@/server/auth/authorization';
import { deleteFile, updateFileTaskLink } from '@/server/files/file.service';
import { requireFileAccess } from '@/server/files/file-access';
import { PROJECT_PERMISSIONS } from '@/server/auth/capabilities';
import { z } from 'zod';

const updateFileLinkSchema = z.object({
  taskId: z.string().min(1),
  linked: z.boolean().default(true),
});

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ fileId: string }> },
) {
  try {
    const user = await requireAuthenticatedUser();
    const { fileId } = await params;
    const body = await request.json().catch(() => null);
    const parsed = updateFileLinkSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'A valid taskId and link state are required' }, { status: 400 });
    }

    // Only someone who can see the file may link it to a task.
    const { file } = await requireFileAccess(user.id, fileId);
    await requireProjectCapability(user.id, file.projectId, 'EDIT_TASK');
    const updated = await updateFileTaskLink(fileId, file.projectId, parsed.data.taskId, parsed.data.linked);
    return NextResponse.json({ file: updated });
  } catch (error) {
    return authErrorResponse(error);
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ fileId: string }> },
) {
  try {
    const user = await requireAuthenticatedUser();
    const { fileId } = await params;
    const { membership } = await requireFileAccess(user.id, fileId);
    await deleteFile(fileId, user.id, PROJECT_PERMISSIONS.DELETE_FILES.includes(membership.role));
    return NextResponse.json({ ok: true });
  } catch (error) {
    return authErrorResponse(error);
  }
}
