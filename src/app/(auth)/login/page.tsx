'use client';

import React, { Suspense, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth, LoginPage } from '@/features/flowdeck/components/auth';
import { AuthPageSkeleton } from '@/components/ui/skeleton';
import { routes } from '@/shared/navigation/routes';
import { toSafeRedirect, withRedirectParam, REDIRECT_PARAM } from '@/shared/navigation/safe-redirect';
import type { AuthMode } from '@/features/flowdeck/components/auth/LoginPage';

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

  useEffect(() => {
    if (auth.ready && auth.isAuthenticated) {
      if (!auth.isOnboarded) {
        // Onboarding must happen before any project workspace is reachable.
        // The redirect (e.g. an invitation link) rides along so a brand-new
        // invitee lands on their invitation once onboarding is done.
        router.replace(withRedirectParam(routes.onboarding(), safeRedirect));
      } else if (safeRedirect) {
        // Honor an invitation (or other safe) redirect after sign-in.
        router.replace(safeRedirect);
      } else {
        router.replace(routes.projects());
      }
    }
  }, [auth.ready, auth.isAuthenticated, auth.isOnboarded, router, safeRedirect]);

  if (!auth.ready) {
    return <AuthPageSkeleton />;
  }

  // Decide where to send the browser after a successful sign-in OR sign-up.
  // Both flows go through `auth.login(email, password, name?)` — when `name`
  // is supplied the function registers first, then signs in. NextAuth's
  // redirect:false flow refreshes SessionProvider before resolving, so an App
  // Router replacement can preserve the current document and avoid replaying
  // every full-page loading boundary after authentication.
  const postLoginUrl = safeRedirect ?? routes.projects();

  const handleLogin = async (email: string, password: string, name?: string) => {
    const result = await auth.login(email, password, name);
    if (result.ok) {
      router.replace(postLoginUrl);
    }
    return result;
  };

  const handleDemoLogin = async () => {
    const result = await auth.demoLogin();
    if (result.ok) {
      router.replace(postLoginUrl);
    }
    return result;
  };

  return <LoginPage onLogin={handleLogin} onDemoLogin={handleDemoLogin} initialMode={initialMode} />;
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
