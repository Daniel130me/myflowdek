import { NextResponse } from 'next/server';
import { requireAuthenticatedUser, authErrorResponse } from '@/server/auth/authorization';
import { updateProfileSchema, updateOwnProfile, getOwnProfile } from '@/server/users/profile.service';

/** GET /api/users/me — the signed-in user's own profile settings (incl. time zone). */
export async function GET() {
  try {
    const user = await requireAuthenticatedUser();
    return NextResponse.json({ profile: await getOwnProfile(user.id) });
  } catch (error) {
    return authErrorResponse(error);
  }
}

/**
 * PATCH /api/users/me — update the signed-in user's own name, job title,
 * avatar colour, time zone or check-in setting. The client refreshes its session afterwards so the new
 * values show everywhere.
 */
export async function PATCH(request: Request) {
  try {
    const user = await requireAuthenticatedUser();
    const body = await request.json().catch(() => null);
    const parsed = updateProfileSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Invalid input' }, { status: 400 });
    }
    const profile = await updateOwnProfile(user.id, parsed.data);
    return NextResponse.json({ profile });
  } catch (error) {
    return authErrorResponse(error);
  }
}
