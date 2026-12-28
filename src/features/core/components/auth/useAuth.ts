'use client';

import { useState, useEffect, useCallback } from 'react';
import { useSession, signIn, signOut } from 'next-auth/react';
import { clearOutbox } from '@/features/pwa/outbox';
import { toAccountFocus, DEFAULT_ACCOUNT_FOCUS, type AccountFocus } from '@/shared/account/account-focus';
import { TWO_FACTOR_SIGN_IN_ERRORS } from '@/shared/auth/two-factor';
import {
  ONBOARDING_STORAGE_KEY,
  DEFAULT_JOB_TITLE_FALLBACK,
  DEFAULT_AVATAR_COLOR,
  DEMO_CREDENTIALS,
  IS_DEMO_ENV,
} from '@/lib/auth.constants';

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: string;
  avatarColor: string;
}

export interface OnboardingData {
  /** Profile name (persisted on the user by the onboarding API). */
  name?: string;
  jobTitle?: string;
  avatarColor?: string;
  projectName: string;
  /** Omitted to let the chosen template (or the brand colour) decide. */
  projectColor?: string;
  projectDesc: string;
  /** Built-in template the first project starts from. */
  templateId?: string;
  /** YYYY-MM-DD — the person's today, so the plan starts on their calendar day. */
  startDate?: string;
  /** YYYY-MM-DD — when the first project should be finished. */
  finishBy?: string;
  invitedMembers: string[];
  preferences: {
    defaultView?: string;
    enableNotifications: boolean;
    /** Omitted to keep whatever theme the person already has. */
    theme?: 'light' | 'dark' | 'system';
  };
}

export interface LoginResult {
  ok: boolean;
  error?: string;
}

/** Derive a display name from an email when the user has none set. */
function nameFromEmail(email: string): string {
  return email.split('@')[0];
}

/**
 * Auth hook backed by NextAuth (credentials provider + PostgreSQL).
 *
 * Keeps the same surface the rest of the app expects (ready,
 * isAuthenticated, isOnboarded, user, login, demoLogin, logout, ...).
 *
 * Onboarding state is sourced from the SERVER (session.user.onboardedAt),
 * NOT localStorage, so the same account stays onboarded across devices and
 * after clearing browser storage. The `completeOnboarding` helper calls the
 * server endpoint which persists the state in a transaction.
 */
export function useAuth() {
  const { data: session, status } = useSession();
  const ready = status !== 'loading';
  const isAuthenticated = status === 'authenticated' && !!session?.user;
  // Source of truth for onboarding is the server-issued session.
  const isOnboarded = isAuthenticated && !!session?.user?.onboardedAt;
  // What the person signed up to do; decides their setup, home and navigation.
  const accountFocus: AccountFocus = toAccountFocus(session?.user?.accountFocus);

  const [onboarding, setOnboarding] = useState<OnboardingData | null>(null);

  // Optional: keep the last-submitted onboarding payload in localStorage as a
  // convenience cache only (e.g. to pre-fill the wizard on a refresh mid-flow).
  // It is NOT authoritative — isOnboarded above is.
  useEffect(() => {
    try {
      const raw = localStorage.getItem(ONBOARDING_STORAGE_KEY);
      setOnboarding(raw ? JSON.parse(raw) : null);
    } catch {
      setOnboarding(null);
    }
  }, []);

  const user: UserProfile | null = session?.user
    ? {
        id: session.user.id,
        name: session.user.name ?? nameFromEmail(session.user.email),
        email: session.user.email,
        role: session.user.jobTitle ?? DEFAULT_JOB_TITLE_FALLBACK,
        avatarColor: session.user.avatarColor ?? DEFAULT_AVATAR_COLOR,
      }
    : null;

  /**
   * Login (and optionally register first when `name` is provided).
   * Returns { ok, error } so callers can handle failures without redirecting.
   */
  const login = useCallback(
    async (email: string, password: string, name?: string, focus: AccountFocus = DEFAULT_ACCOUNT_FOCUS, twoFactorCode?: string): Promise<LoginResult> => {
      const cleanEmail = email.trim().toLowerCase();

      // If a name is supplied, treat this as a registration request first.
      if (name) {
        try {
          const res = await fetch('/api/auth/register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name, email: cleanEmail, password, accountFocus: focus }),
          });
          if (!res.ok) {
            const data = await res.json().catch(() => ({}));
            return { ok: false, error: data.error ?? 'Registration failed' };
          }
        } catch {
          return { ok: false, error: 'Network error during registration' };
        }
      }

      const result = await signIn('credentials', {
        email: cleanEmail,
        password,
        // Second try for accounts with two-step sign-in on.
        ...(twoFactorCode ? { code: twoFactorCode } : {}),
        redirect: false,
      });

      if (result?.error) {
        // authorize() throws this when REQUIRE_EMAIL_VERIFICATION is on and
        // the account has no verified email — the login page turns it into a
        // verify notice with a resend action.
        if (result.error === 'EMAIL_NOT_VERIFIED') {
          return { ok: false, error: 'EMAIL_NOT_VERIFIED' };
        }
        // Two-step sign-in: the login page asks for (or re-asks for) a code.
        if ((Object.values(TWO_FACTOR_SIGN_IN_ERRORS) as string[]).includes(result.error)) {
          return { ok: false, error: result.error };
        }
        // Registration path: the account WAS created, but the immediate
        // sign-in failed (e.g. the register attempt already consumed part of
        // the rate-limit budget). "Invalid email or password" would be a
        // lie, and a retry would then hit "already exists" — stranding the
        // user between contradictions (audit Table 7.1). Tell the truth.
        if (name) {
          return { ok: false, error: 'Account created - please sign in' };
        }
        return { ok: false, error: 'Invalid email or password' };
      }
      return { ok: true };
    },
    [],
  );

  /** Sign in as the seeded demo project manager (Wale Johnson).
   *
   * Defense in depth: the button is hidden by the same IS_DEMO_ENV switch,
   * but the hook also refuses to fire outside demo environments so a stray
   * caller can never round-trip known credentials at a production server
   * (Low: demo-credentials gating).
   */
  const demoLogin = useCallback(async (): Promise<LoginResult> => {
    if (!IS_DEMO_ENV) {
      return { ok: false, error: 'Demo login is disabled in production' };
    }
    const result = await signIn('credentials', {
      email: DEMO_CREDENTIALS.email,
      password: DEMO_CREDENTIALS.password,
      redirect: false,
    });
    if (result?.error) {
      return { ok: false, error: 'Demo account unavailable' };
    }
    return { ok: true };
  }, []);

  const logout = useCallback(() => {
    // Offline changes are tied to this account; don't leave them on a shared device.
    void clearOutbox().finally(() => signOut({ redirect: false }));
  }, []);

  const updateUser = useCallback((patch: Partial<UserProfile>) => {
    // Local-only optimistic update; the source of truth is the DB. A full
    // profile update endpoint can be added later. For now we just refresh the
    // session so the UI reflects server-side changes.
    void patch;
  }, []);

  /**
   * Persist onboarding server-side in a single transaction (creates the
   * workspace, OWNER membership, first project, and sets user.onboardedAt).
   * The local cache is updated only as a convenience; the session is the
   * source of truth and is refreshed via `update` from next-auth/react.
   */
  const completeOnboarding = useCallback(async (data: OnboardingData): Promise<{ ok: boolean; error?: string; projectId?: string }> => {
    try {
      const res = await fetch('/api/onboarding', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        return { ok: false, error: body.error ?? 'Onboarding failed' };
      }
      const body = await res.json().catch(() => ({}));
      localStorage.setItem(ONBOARDING_STORAGE_KEY, JSON.stringify(data));
      setOnboarding(data);
      // The caller refetches the session so onboardedAt is reflected, then
      // opens the first project directly.
      const projectId = typeof body?.project?.id === 'string' ? body.project.id : undefined;
      return { ok: true, projectId };
    } catch {
      return { ok: false, error: 'Network error during onboarding' };
    }
  }, []);

  const resetOnboarding = useCallback(() => {
    localStorage.removeItem(ONBOARDING_STORAGE_KEY);
    setOnboarding(null);
  }, []);

  return {
    ready,
    isAuthenticated,
    isOnboarded,
    accountFocus,
    user,
    onboarding,
    login,
    demoLogin,
    logout,
    updateUser,
    completeOnboarding,
    resetOnboarding,
  };
}
