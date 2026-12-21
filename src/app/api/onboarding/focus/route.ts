import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAuthenticatedUser, authErrorResponse } from '@/server/auth/authorization';
import { changeAccountFocusBeforeOnboarding } from '@/server/onboarding/freelancer.service';
import { ACCOUNT_FOCUSES } from '@/shared/account/account-focus';

const bodySchema = z.object({ accountFocus: z.enum(ACCOUNT_FOCUSES) }).strict();

/**
 * PATCH /api/onboarding/focus
 *
 * Switch between the team and freelancer setup before onboarding finishes
 * (for someone who picked the wrong option at sign-up). The client refreshes
 * its session afterwards so routing picks up the new focus.
 */
export async function PATCH(request: Request) {
  try {
    const user = await requireAuthenticatedUser();
    const parsed = bodySchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: 'Choose team or freelance work.' }, { status: 400 });
    }
    const result = await changeAccountFocusBeforeOnboarding(user.id, parsed.data.accountFocus);
    return NextResponse.json(result);
  } catch (error) {
    return authErrorResponse(error);
  }
}
