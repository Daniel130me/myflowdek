import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAuthenticatedUser } from '@/server/auth/authorization';
import { apiError, validationError } from '@/server/http/responses';
import { EMAIL_CATEGORIES, setEmailPreference, type EmailCategory } from '@/server/email/email-preferences';

const preferencesSchema = z
  .object(Object.fromEntries(Object.keys(EMAIL_CATEGORIES).map((key) => [key, z.boolean().optional()])) as Record<EmailCategory, z.ZodOptional<z.ZodBoolean>>)
  .strict()
  .refine((input) => Object.values(input).some((value) => value !== undefined), 'Nothing to change.');

/** PATCH /api/users/me/email-preferences — turn optional emails on or off from Settings. */
export async function PATCH(request: Request) {
  try {
    const user = await requireAuthenticatedUser();
    const parsed = preferencesSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return validationError(parsed.error);
    for (const [category, enabled] of Object.entries(parsed.data) as Array<[EmailCategory, boolean | undefined]>) {
      if (enabled !== undefined) await setEmailPreference(user.id, category, enabled, 'settings');
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiError(error, 'PATCH /api/users/me/email-preferences');
  }
}
