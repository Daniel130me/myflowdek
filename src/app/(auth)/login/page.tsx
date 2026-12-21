'use client';

import React, { Suspense, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth, LoginPage } from '@/features/core/components/auth';
import { AuthPageSkeleton } from '@/components/ui/skeleton';
import { toSafeRedirect, withRedirectParam, REDIRECT_PARAM } from '@/shared/navigation/safe-redirect';
import type { AuthMode } from '@/features/core/components/auth/LoginPage';
import { homeRouteFor, onboardingRouteFor } from '@/shared/navigation/home-route';
import { accountFocusFromQuery, ACCOUNT_FOCUS_QUERY_PARAM, type AccountFocus } from '@/shared/account/account-focus';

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
  const handleLogin = (email: string, password: string, name?: string, focus?: AccountFocus) =>
    auth.login(email, password, name, focus);

  const handleDemoLogin = () => auth.demoLogin();

  return <LoginPage onLogin={handleLogin} onDemoLogin={handleDemoLogin} initialMode={initialMode} initialFocus={initialFocus} />;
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
