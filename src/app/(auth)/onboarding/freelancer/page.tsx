'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { useAuth } from '@/features/core/components/auth';
import { FreelancerSetup } from '@/features/talent/onboarding/FreelancerSetup';
import { AuthPageSkeleton } from '@/components/ui/skeleton';
import { routes } from '@/shared/navigation/routes';
import { homeRouteFor } from '@/shared/navigation/home-route';
import { readRedirectParam, withRedirectParam } from '@/shared/navigation/safe-redirect';
import { readApiMessage } from '@/features/talent/types';

/**
 * `/onboarding/freelancer`: first-run setup for people who signed up to find
 * freelance work. They build their professional profile instead of a
 * workspace. Team accounts are sent to the workspace setup, and set-up
 * accounts to their home.
 */
export default function FreelancerOnboardingPage() {
  const auth = useAuth();
  const router = useRouter();
  const { update: updateSession } = useSession();

  useEffect(() => {
    if (!auth.ready) return;
    if (!auth.isAuthenticated) {
      router.replace(routes.login());
    } else if (auth.isOnboarded) {
      router.replace(readRedirectParam(window.location.search) ?? homeRouteFor(auth.accountFocus));
    } else if (auth.accountFocus !== 'FREELANCE') {
      router.replace(withRedirectParam(routes.onboarding(), readRedirectParam(window.location.search)));
    }
  }, [auth.ready, auth.isAuthenticated, auth.isOnboarded, auth.accountFocus, router]);

  if (!auth.ready || !auth.isAuthenticated || auth.isOnboarded || auth.accountFocus !== 'FREELANCE') {
    return <AuthPageSkeleton />;
  }

  const finish = async () => {
    const response = await fetch('/api/onboarding/freelancer', { method: 'POST' });
    if (!response.ok) throw new Error(await readApiMessage(response));
    // Refresh the session so onboardedAt is set before the shell checks it.
    await updateSession();
    router.replace(readRedirectParam(window.location.search) ?? routes.freelancerHome());
  };

  const switchToTeam = async () => {
    const response = await fetch('/api/onboarding/focus', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accountFocus: 'TEAM' }),
    });
    if (!response.ok) throw new Error(await readApiMessage(response));
    await updateSession();
    router.replace(withRedirectParam(routes.onboarding(), readRedirectParam(window.location.search)));
  };

  return <FreelancerSetup onFinish={finish} onSwitchToTeam={switchToTeam} />;
}
