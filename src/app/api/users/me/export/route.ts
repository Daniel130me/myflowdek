import { NextResponse } from 'next/server';
import { RATE_LIMITS } from '@/lib/rate-limit';
import { requireAuthenticatedUser } from '@/server/auth/authorization';
import { apiError } from '@/server/http/responses';
import { limitOrNull } from '@/server/http/limits';
import { buildDataExport } from '@/server/users/data-export.service';

/**
 * GET /api/users/me/export — download "your data" as a JSON file. Limited
 * per hour because it reads a lot; never cached by the browser or proxies.
 */
export async function GET() {
  try {
    const user = await requireAuthenticatedUser();
    const limited = limitOrNull(`data-export:${user.id}`, RATE_LIMITS.dataExport, 'You have downloaded your data a few times already. Please try again in an hour.');
    if (limited) return limited;

    const data = await buildDataExport(user.id);
    const day = new Date().toISOString().slice(0, 10);
    return new NextResponse(JSON.stringify(data, null, 2), {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="swifter-manager-data-${day}.json"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    return apiError(error, 'GET /api/users/me/export');
  }
}
