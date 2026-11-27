'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { routes } from '@/shared/navigation/routes';
import { passwordSchema, PASSWORD_POLICY_HINT } from '@/lib/password-policy';
import { cn } from '@/lib/utils';

/* Shared screen + card chrome for the two states below. */
const SCREEN_CLASSES = 'flex min-h-dvh items-center justify-center bg-background';
const CARD_CLASSES = 'w-full max-w-[420px] rounded-2xl bg-card px-8 py-10 shadow-[0_4px_24px_rgba(0,0,0,0.08)]';
const LABEL_CLASSES = 'mb-1.5 block text-[13px] font-semibold text-foreground';
const INPUT_CLASSES = 'w-full rounded-btn border border-border px-3.5 py-3 text-sm outline-none';

/**
 * Password reset page — the user arrives here after clicking the reset
 * link in their email. The token is in the URL query string.
 *
 * Flow:
 *   1. User clicks email link → /reset-password?token=xxx
 *   2. User enters a new password
 *   3. Page submits token + password to POST /api/auth/reset-password
 *   4. On success → redirect to /login with a success message
 *   5. On failure → show error
 */
export default function ResetPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [status, setStatus] = useState<'form' | 'submitting' | 'success' | 'error'>('form');
  const [errorMessage, setErrorMessage] = useState('');

  // Landing here without a token means the visitor came directly (e.g. typed
  // the URL) rather than from a reset email — send them to the email step
  // instead of showing a dead-end error form.
  useEffect(() => {
    if (!new URLSearchParams(window.location.search).get('token')) {
      router.replace(routes.forgotPassword());
    }
  }, [router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    const token = new URLSearchParams(window.location.search).get('token');
    if (!token) {
      setStatus('error');
      setErrorMessage('No reset token found in the URL.');
      return;
    }

    // Validate password against the policy.
    const parsed = passwordSchema.safeParse(password);
    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message ?? 'Invalid password');
      return;
    }

    if (password !== confirmPassword) {
      setErrorMessage('Passwords do not match');
      return;
    }

    setStatus('submitting');
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password }),
      });
      const data = await res.json();
      if (res.ok) {
        setStatus('success');
        setTimeout(() => router.push('/login?reset=true'), 3000);
      } else {
        setStatus('error');
        setErrorMessage(data.error ?? 'Reset failed.');
      }
    } catch {
      setStatus('error');
      setErrorMessage('Network error. Please try again.');
    }
  };

  return (
    <div className={SCREEN_CLASSES}>
      <div className={CARD_CLASSES}>
        {status === 'success' ? (
          <div className="text-center">
            <div className="mb-4 text-[32px]">✅</div>
            <h2 className="mb-2 text-xl font-bold text-green">Password reset!</h2>
            <p className="text-sm text-muted-foreground">Your password has been updated. Redirecting to login…</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit}>
            <h2 className="mb-2 text-xl font-bold text-foreground">Reset your password</h2>
            <p className="mb-6 text-[13px] text-muted-foreground">{PASSWORD_POLICY_HINT}</p>

            {errorMessage && (
              <div className="mb-4 rounded-lg bg-[#FEF2F2] px-3 py-2.5 text-[13px] text-red">
                {errorMessage}
              </div>
            )}

            <label className={LABEL_CLASSES}>New password</label>
            <input
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="••••••••"
              required
              autoFocus
              className={cn(INPUT_CLASSES, 'mb-4')}
            />

            <label className={LABEL_CLASSES}>Confirm password</label>
            <input
              type="password"
              value={confirmPassword}
              onChange={e => setConfirmPassword(e.target.value)}
              placeholder="••••••••"
              required
              className={cn(INPUT_CLASSES, 'mb-6')}
            />

            <button
              type="submit"
              disabled={status === 'submitting'}
              className={cn(
                'w-full rounded-btn border-0 py-3 text-sm font-semibold text-white',
                status === 'submitting' ? 'cursor-not-allowed bg-border' : 'cursor-pointer bg-primary',
              )}
            >
              {status === 'submitting' ? 'Resetting…' : 'Reset password'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
