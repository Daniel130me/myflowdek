'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { getProviders, signIn } from 'next-auth/react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth, LoginPage } from '@/features/core/components/auth';
import { AuthPageSkeleton } from '@/components/ui/skeleton';
import { toSafeRedirect, withRedirectParam, REDIRECT_PARAM } from '@/shared/navigation/safe-redirect';
import type { AuthMode } from '@/features/core/components/auth/LoginPage';
import { homeRouteFor, onboardingRouteFor } from '@/shared/navigation/home-route';
import { routes } from '@/shared/navigation/routes';
import { accountFocusFromQuery, ACCOUNT_FOCUS_QUERY_PARAM, type AccountFocus } from '@/shared/account/account-focus';
import {
  forgetSignupFocus,
  GOOGLE_PROVIDER_ID,
  googleSignInErrorMessage,
  rememberSignupFocus,
} from '@/shared/auth/google-sign-in';

/**
 * Inner component that reads `useSearchParams()` and decides where to send
 * the user after a successful sign-in or registration.
 *
 * Next.js 16 requires `useSearchParams` to be inside a `<Suspense>` boundary
 * for client components during prerender, so this is split out of the page
 * default export and wrapped below.
 */
function AuthLoginPageInner() {
  const auth = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  // Only same-origin paths are honoured (see toSafeRedirect for the rules).
  const safeRedirect = toSafeRedirect(searchParams.get(REDIRECT_PARAM));
  // `/login?mode=signup` opens the sign-up form directly (for marketing links).
  const initialMode: AuthMode = searchParams.get('mode') === 'signup' ? 'signup' : 'signin';
  // `?as=freelancer` (the "Join as a freelancer" links) pre-selects freelance work.
  const initialFocus = accountFocusFromQuery(searchParams.get(ACCOUNT_FOCUS_QUERY_PARAM));
  // A refused or interrupted Google sign-in comes back here as ?error=.
  const initialError = googleSignInErrorMessage(searchParams.get('error'));

  // The Google button shows only when Google sign-in is set up on the server.
  const [googleEnabled, setGoogleEnabled] = useState(false);
  useEffect(() => {
    let cancelled = false;
    getProviders()
      .then((providers) => {
        if (!cancelled) setGoogleEnabled(Boolean(providers?.[GOOGLE_PROVIDER_ID]));
      })
      .catch(() => {
        // No list, no button: email sign-in still works.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (auth.ready && auth.isAuthenticated) {
      if (!auth.isOnboarded) {
        // Onboarding must happen before any project workspace is reachable.
        // The redirect (e.g. an invitation link) rides along so a brand-new
        // invitee lands on their invitation once onboarding is done.
        router.replace(withRedirectParam(onboardingRouteFor(auth.accountFocus), safeRedirect));
      } else if (safeRedirect) {
        // Honor an invitation (or other safe) redirect after sign-in.
        router.replace(safeRedirect);
      } else {
        router.replace(homeRouteFor(auth.accountFocus));
      }
    }
  }, [auth.ready, auth.isAuthenticated, auth.isOnboarded, auth.accountFocus, router, safeRedirect]);

  if (!auth.ready) {
    return <AuthPageSkeleton />;
  }

  // Both sign-in and sign-up go through `auth.login(email, password, name?)`;
  // with a name it registers first, then signs in. NextAuth's redirect:false
  // flow refreshes SessionProvider before resolving, so the effect above sees
  // the new session and routes by its onboarding state and account focus
  // (freelancers and teams land in different places). Navigating here too
  // would race it with a stale, signed-out view of the session.
  const handleLogin = (email: string, password: string, name?: string, focus?: AccountFocus, twoFactorCode?: string) =>
    auth.login(email, password, name, focus, twoFactorCode);

  const handleDemoLogin = () => auth.demoLogin();

  /**
   * Off to Google and back to this page (with any invitation redirect kept),
   * where the effect above routes by onboarding state and account focus.
   * Sign-up carries the chosen focus in a short-lived cookie; sign-in clears
   * any earlier one so an existing account is never changed by it.
   */
  const handleGoogle = (mode: AuthMode, focus: AccountFocus) => {
    if (mode === 'signup') rememberSignupFocus(focus);
    else forgetSignupFocus();
    signIn(GOOGLE_PROVIDER_ID, { callbackUrl: withRedirectParam(routes.login(), safeRedirect) });
  };

  return (
    <LoginPage
      onLogin={handleLogin}
      onDemoLogin={handleDemoLogin}
      initialMode={initialMode}
      initialFocus={initialFocus}
      onGoogle={googleEnabled ? handleGoogle : undefined}
      initialError={initialError}
    />
  );
}

export default function AuthLoginPage() {
  return (
    <Suspense
      fallback={<AuthPageSkeleton />}
    >
      <AuthLoginPageInner />
    </Suspense>
  );
}
