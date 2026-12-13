import { NextResponse } from 'next/server';
import { AuthError, requireAuthenticatedUser } from '@/server/auth/authorization';
import { authorizationUrl, parseStorageProvider } from '@/server/storage/storage.service';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ provider: string }> },
) {
  try {
    const user = await requireAuthenticatedUser();
    const { provider: slug } = await params;
    const returnTo = new URL(request.url).searchParams.get('returnTo');
    return NextResponse.redirect(
      authorizationUrl(parseStorageProvider(slug), user.id, request, undefined, returnTo),
    );
  } catch (error) {
    // Log configuration failures without disclosing credentials to the browser.
    console.error('[storage authorize]', error instanceof Error ? error.message : 'Unknown error');
    const detail = error instanceof AuthError ? error.message : 'Storage configuration is incomplete. Contact your administrator.';
    const target = new URL('/settings', request.url);
    target.searchParams.set('storage_error', detail);
    return NextResponse.redirect(target);
  }
}
