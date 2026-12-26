'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { useTheme } from 'next-themes';
import { toast } from 'sonner';
import { useAuth, OnboardingFlow, type OnboardingData } from '@/features/core/components/auth';
import { routes } from '@/shared/navigation/routes';
import { readRedirectParam, withRedirectParam } from '@/shared/navigation/safe-redirect';
import { homeRouteFor } from '@/shared/navigation/home-route';
import { AuthPageSkeleton } from '@/components/ui/skeleton';

/**
 * Where to go once onboarding is done: the validated `?redirect=` target
 * (for example an invitation the user opened before signing up), else the
 * first project's board — where tasks are added one line at a time — else
 * the projects list. Read from window.location to avoid a Suspense boundary.
 */
function postOnboardingUrl(projectId?: string): string {
  return readRedirectParam(window.location.search)
    ?? (projectId ? routes.projectBoard(projectId) : routes.projects());
}

/** The freelancer setup, carrying along any page the person was headed to. */
function freelancerSetupUrl(): string {
  return withRedirectParam(routes.freelancerOnboarding(), readRedirectParam(window.location.search));
}

export default function AuthOnboardingPage() {
  const auth = useAuth();
  const router = useRouter();
  const { update: updateSession } = useSession();
  const { setTheme } = useTheme();
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  // Set once the server has accepted the setup. From then on the wizard is
  // never rendered again: refreshing the session briefly re-renders this
  // page, and the remounted wizard used to flash back to its first step
  // while the app was loading.
  const [finished, setFinished] = useState(false);

  // Redirect unauthenticated users to login; fully-onboarded users to the app.
  // Skipped after our own submit, which navigates to the new project itself.
  useEffect(() => {
    if (auth.ready && !finished) {
      if (!auth.isAuthenticated) {
        router.replace(routes.login());
      } else if (auth.isOnboarded) {
        router.replace(readRedirectParam(window.location.search) ?? homeRouteFor(auth.accountFocus));
      } else if (auth.accountFocus === 'FREELANCE') {
        // Freelancers never need a workspace: they get the profile setup.
        router.replace(freelancerSetupUrl());
      }
    }
  }, [auth.ready, auth.isAuthenticated, auth.isOnboarded, auth.accountFocus, router, finished]);

  if (finished || !auth.ready || !auth.user || auth.accountFocus === 'FREELANCE') {
    return <AuthPageSkeleton />;
  }

  // Someone who picked "Run projects with my team" by mistake can still
  // switch to the freelancer setup before finishing.
  const switchToFreelance = async () => {
    setSubmitting(true);
    const response = await fetch('/api/onboarding/focus', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accountFocus: 'FREELANCE' }),
    }).catch(() => null);
    if (!response?.ok) {
      setSubmitting(false);
      toast.error('Could not switch to the freelancer setup. Please try again.');
      return;
    }
    await updateSession();
    router.replace(freelancerSetupUrl());
  };

  // Persist onboarding server-side, then refresh the session so the JWT
  // carries the new onboardedAt timestamp, then navigate to the app.
  const submitOnboarding = async (data: OnboardingData) => {
    if (submitting) return; // a double click must not post twice (the server would 409)
    setSubmitting(true);
    setSubmitError(null);
    const result = await auth.completeOnboarding(data);
    if (result.ok) {
      setFinished(true);
      // Apply a theme chosen during setup right away.
      const chosenTheme = data.preferences.theme;
      if (chosenTheme) setTheme(chosenTheme);
      // Refetch the session so `isOnboarded` flips to true before navigate.
      await updateSession();
      router.replace(postOnboardingUrl(result.projectId));
    } else {
      setSubmitting(false);
      // Failures must be visible: the wizard stays mounted, so surface both a
      // toast and an inline banner above it (audit H-15 — this used to be a
      // console.error with zero user feedback).
      setSubmitError(result.error ?? 'Something went wrong. Please try again.');
      toast.error(result.error ?? 'Something went wrong. Please try again.');
    }
  };

  // Skipping creates no project of the person's own; the practice project
  // is still added so the app does not open empty.
  const handleSkip = () =>
    submitOnboarding({
      projectName: '',
      projectDesc: '',
      invitedMembers: [],
      preferences: { enableNotifications: true },
    });

  return (
    <>
      {submitError && (
        <div
          role="alert"
          className="fixed top-4 left-1/2 z-[10000] max-w-[420px] -translate-x-1/2 rounded-btn border border-[#FECACA] bg-[#FEF2F2] px-4 py-2.5 text-center text-[13.5px] text-[#B91C1C] shadow-[0_4px_12px_rgba(0,0,0,0.08)] dark:border-[#7F1D1D] dark:bg-[#2A0D0D] dark:text-[#FCA5A5]"
        >
          {submitError}
        </div>
      )}
      <OnboardingFlow
        user={auth.user}
        onComplete={(data) => void submitOnboarding(data)}
        onSkip={() => void handleSkip()}
        submitting={submitting}
        switchPrompt={{
          question: 'Here to find freelance work?',
          actionLabel: 'Set up a freelancer profile',
          onSelect: () => void switchToFreelance(),
          disabled: submitting,
        }}
      />
    </>
  );
}
