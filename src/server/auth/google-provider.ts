import { cookies } from 'next/headers';
import GoogleProvider, { type GoogleProfile } from 'next-auth/providers/google';
import { platformSettings } from '@/server/settings/platform-settings';
import { isAccountFocus } from '@/shared/account/account-focus';
import { GOOGLE_PROVIDER_ID, SIGNUP_FOCUS_COOKIE, type GoogleSignInDenial } from '@/shared/auth/google-sign-in';
import { resolveGoogleSignIn, type SignedInAccount } from './google-sign-in';

/**
 * "Continue with Google", as a NextAuth provider.
 *
 * The client ID and secret come from platform settings, always as one pair:
 * both saved on the admin page, else GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET,
 * else the Google Drive client (GOOGLE_DRIVE_CLIENT_ID / _SECRET) on the
 * server. With none set, the provider is left out and the login page shows
 * no Google button.
 */

/** What the provider hands NextAuth: the account, or why it was refused. */
export type GoogleSignInUser =
  | (SignedInAccount & { denied?: undefined })
  | { id: string; email: string; denied: GoogleSignInDenial };

/** Placeholder id NextAuth requires on a refused sign-in; the signIn callback stops it. */
const DENIED_USER_ID = 'google-sign-in-denied';

export async function loadGoogleCredentials(): Promise<{ clientId: string; clientSecret: string } | null> {
  const { googleClientId, googleClientSecret } = await platformSettings.resolve();
  return googleClientId && googleClientSecret ? { clientId: googleClientId, clientSecret: googleClientSecret } : null;
}

/** The sign-up choice made before leaving for Google, if a valid one is there. */
async function readSignupFocus() {
  try {
    const value = (await cookies()).get(SIGNUP_FOCUS_COOKIE)?.value;
    return isAccountFocus(value) ? value : null;
  } catch {
    return null;
  }
}

export function googleProvider(credentials: { clientId: string; clientSecret: string }) {
  return GoogleProvider({
    id: GOOGLE_PROVIDER_ID,
    clientId: credentials.clientId,
    clientSecret: credentials.clientSecret,
    // Always let the person pick which Google account to use.
    authorization: { params: { prompt: 'select_account' } },
    async profile(profile: GoogleProfile): Promise<GoogleSignInUser> {
      const result = await resolveGoogleSignIn(
        { sub: profile.sub, email: profile.email, email_verified: profile.email_verified, name: profile.name },
        await readSignupFocus(),
      );
      // NextAuth needs an id and email even on a refusal; neither is used.
      return result.ok ? result.account : { id: DENIED_USER_ID, email: '', denied: result.reason };
    },
  });
}
