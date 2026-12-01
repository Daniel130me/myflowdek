import { NextResponse } from 'next/server';
import {
  requireAuthenticatedUser,
  requireProjectCapability,
  authErrorResponse,
  AuthError,
} from '@/server/auth/authorization';
import { db } from '@/server/db/client';

/** Delete a time log belonging to the specified task. Members may delete
 * their own entries; project owners and admins may also delete others'. */
export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ taskId: string; logId: string }> },
) {
  try {
    const user = await requireAuthenticatedUser();
    const { taskId, logId } = await params;
    const entry = await db.timeLog.findFirst({
      where: { id: logId, taskId },
      select: { userId: true, projectId: true, task: { select: { projectId: true } } },
    });
    if (!entry || entry.projectId !== entry.task.projectId) {
      throw new AuthError('Time log not found', 404);
    }

    const membership = await requireProjectCapability(user.id, entry.projectId, 'EDIT_TASK');
    const managesOthers = membership.role === 'OWNER' || membership.role === 'ADMIN';
    if (!managesOthers && entry.userId !== user.id) {
      throw new AuthError('You may only delete your own time logs', 403);
    }

    const result = await db.timeLog.deleteMany({
      where: {
        id: logId, taskId, projectId: entry.projectId,
        ...(managesOthers ? {} : { userId: user.id }),
      },
    });
    if (result.count === 0) throw new AuthError('Time log not found', 404);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return authErrorResponse(error);
  }
}
