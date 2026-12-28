import { NextResponse } from 'next/server';
import { requireAuthenticatedUser, requireWorkspaceCapability, authErrorResponse } from '@/server/auth/authorization';
import { activityQuerySchema, listWorkspaceActivity } from '@/server/workspaces/activity-log.service';

/**
 * GET /api/workspaces/:workspaceId/activity?before=…&actorId=…
 *
 * The workspace activity log. Owners and admins only: it shows member
 * changes and work across every project, including ones a member can't open.
 */
export async function GET(request: Request, { params }: { params: Promise<{ workspaceId: string }> }) {
  try {
    const user = await requireAuthenticatedUser();
    const { workspaceId } = await params;
    await requireWorkspaceCapability(user.id, workspaceId, 'MANAGE_WORKSPACE');

    const query = Object.fromEntries(new URL(request.url).searchParams);
    const parsed = activityQuerySchema.safeParse(query);
    if (!parsed.success) return NextResponse.json({ error: 'Invalid filter.' }, { status: 400 });

    return NextResponse.json(await listWorkspaceActivity(workspaceId, parsed.data));
  } catch (error) {
    return authErrorResponse(error);
  }
}
