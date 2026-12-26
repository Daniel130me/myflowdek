import { NextResponse } from 'next/server';
import { requireAuthenticatedUser, authErrorResponse } from '@/server/auth/authorization';
import { checkInAnswersSchema, getCheckIn, recordCheckIn, todayForUser } from '@/server/check-ins/check-in.service';

/** GET /api/check-ins — the signed-in person's check-in for their own today. */
export async function GET() {
  try {
    const user = await requireAuthenticatedUser();
    return NextResponse.json(await getCheckIn(user.id));
  } catch (error) {
    return authErrorResponse(error);
  }
}

/** POST /api/check-ins — save answers from inside the app. The day is the person's own today. */
export async function POST(request: Request) {
  try {
    const user = await requireAuthenticatedUser();
    const parsed = checkInAnswersSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Invalid request' }, { status: 400 });
    return NextResponse.json(await recordCheckIn(user.id, await todayForUser(user.id), parsed.data.answers));
  } catch (error) {
    return authErrorResponse(error);
  }
}
