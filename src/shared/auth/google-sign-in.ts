import type { AccountFocus } from '@/shared/account/account-focus';

/**
 * Shared names for "Continue with Google", used by the login page (browser)
 * and the sign-in code (server).
 */

/** NextAuth's id for the Google provider (also in /api/auth/callback/google). */
export const GOOGLE_PROVIDER_ID = 'google';

/**
 * Cookie the sign-up form sets just before going to Google, so a brand-new
 * account gets the choice the person made ("Find freelance work" or "Run
 * projects with my team"). Not sensitive; the server checks its value.
 */
export const SIGNUP_FOCUS_COOKIE = 'sm_signup_focus';
/** Long enough to finish Google's screens, short enough not to linger. */
export const SIGNUP_FOCUS_COOKIE_MAX_AGE_SECONDS = 10 * 60;

/** Why a Google sign-in was refused; sent back to the login page as ?error=. */
export const GOOGLE_SIGN_IN_DENIALS = {
  google_email_unverified: "Your Google account's email address isn't verified with Google, so we can't use it to sign you in.",
  google_account_conflict: 'This email is already linked to a different Google account. Sign in with that Google account or with your password.',
  account_inactive: 'This account is turned off. Contact support if you think that is a mistake.',
} as const;

export type GoogleSignInDenial = keyof typeof GOOGLE_SIGN_IN_DENIALS;

/** Shown for NextAuth's own error codes (OAuthSignin, OAuthCallback, AccessDenied, …). */
export const GOOGLE_SIGN_IN_FALLBACK_ERROR = "Google sign-in didn't finish. Please try again.";

/** NextAuth error codes that come from an OAuth (Google) attempt. */
const OAUTH_ERROR_CODES = new Set(['OAuthSignin', 'OAuthCallback', 'OAuthCreateAccount', 'OAuthAccountNotLinked', 'Callback', 'AccessDenied', 'Configuration']);

/** The message for an ?error= value on the login page, or null when it isn't a Google one. */
export function googleSignInErrorMessage(code: string | null): string | null {
  if (!code) return null;
  if (code in GOOGLE_SIGN_IN_DENIALS) return GOOGLE_SIGN_IN_DENIALS[code as GoogleSignInDenial];
  return OAUTH_ERROR_CODES.has(code) ? GOOGLE_SIGN_IN_FALLBACK_ERROR : null;
}

/** Remember the sign-up choice for the trip to Google and back. */
export function rememberSignupFocus(focus: AccountFocus) {
  document.cookie = `${SIGNUP_FOCUS_COOKIE}=${focus}; Max-Age=${SIGNUP_FOCUS_COOKIE_MAX_AGE_SECONDS}; Path=/; SameSite=Lax; Secure`;
}

/** Signing in (not signing up) must not reuse an earlier, abandoned choice. */
export function forgetSignupFocus() {
  document.cookie = `${SIGNUP_FOCUS_COOKIE}=; Max-Age=0; Path=/; SameSite=Lax; Secure`;
}
