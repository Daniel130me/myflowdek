import { NextResponse } from 'next/server';
import { requireAuthenticatedUser, requireProjectCapability, authErrorResponse } from '@/server/auth/authorization';
import { db } from '@/server/db/client';

export async function GET(_request: Request, { params }: { params: Promise<{ projectId: string }> }) {
  try {
    const user = await requireAuthenticatedUser();
    const { projectId } = await params;
    await requireProjectCapability(user.id, projectId, 'VIEW_PROJECT');
    const activity = await db.activityEntry.findMany({
      where: { projectId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 30,
      select: { id: true, taskId: true, description: true, createdAt: true, task: { select: { name: true } }, author: { select: { name: true } } },
    });
    return NextResponse.json({ activity });
  } catch (error) {
    return authErrorResponse(error);
  }
}
