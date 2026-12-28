import { NextResponse } from 'next/server';
import { RATE_LIMITS } from '@/lib/rate-limit';
import { requireAuthenticatedUser } from '@/server/auth/authorization';
import { apiError } from '@/server/http/responses';
import { limitOrNull } from '@/server/http/limits';
import { deleteAccount, deleteAccountSchema, deletionPreview } from '@/server/users/account-deletion.service';
import { confirmIdentity, identityRequirements } from '@/server/users/confirm-identity';

/**
 * GET /api/users/me/deletion — what deleting the account would do, what
 * must be settled first, and what the person must enter to confirm.
 */
export async function GET() {
  try {
    const user = await requireAuthenticatedUser();
    const [preview, requires] = await Promise.all([deletionPreview(user.id), identityRequirements(user.id)]);
    return NextResponse.json({ ...preview, requires });
  } catch (error) {
    return apiError(error, 'GET /api/users/me/deletion');
  }
}

/** POST /api/users/me/deletion — delete the account (password/code and "DELETE" required). */
export async function POST(request: Request) {
  try {
    const user = await requireAuthenticatedUser();
    const limited = limitOrNull(`delete-account:${user.id}`, RATE_LIMITS.accountSecurity);
    if (limited) return limited;
    const parsed = deleteAccountSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Check the form.' }, { status: 400 });
    await confirmIdentity(user.id, parsed.data, 'account_delete');
    await deleteAccount(user.id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiError(error, 'POST /api/users/me/deletion');
  }
}
