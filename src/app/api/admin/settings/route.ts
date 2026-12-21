import { NextRequest, NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { requireSuperAdmin, authErrorResponse } from '@/server/auth/authorization';
import { ServiceError } from '@/server/http/errors';
import { platformSettings, updatePlatformSettingsSchema } from '@/server/settings/platform-settings';

/**
 * GET /api/admin/settings
 *
 * Platform settings with where each value comes from. Secrets show only
 * their last characters. SUPER_ADMIN only.
 */
export async function GET() {
  try {
    await requireSuperAdmin();
    return NextResponse.json({ settings: await platformSettings.view() });
  } catch (error) {
    return authErrorResponse(error);
  }
}

/**
 * PATCH /api/admin/settings
 *
 * Save settings (a value) or go back to the server's value (null). All or
 * nothing, audit-logged. SUPER_ADMIN only.
 */
export async function PATCH(req: NextRequest) {
  try {
    const admin = await requireSuperAdmin();
    const input = updatePlatformSettingsSchema.parse(await req.json());
    return NextResponse.json({ settings: await platformSettings.update(admin.id, input) });
  } catch (error) {
    if (error instanceof ServiceError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    if (error instanceof ZodError) {
      return NextResponse.json({ error: error.issues[0]?.message ?? 'Check the values and try again.' }, { status: 400 });
    }
    return authErrorResponse(error);
  }
}
