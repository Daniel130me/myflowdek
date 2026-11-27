'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { routes } from '@/shared/navigation/routes';
import { cn } from '@/lib/utils';

/* Shared screen + card chrome for the two states below. */
const SCREEN_CLASSES = 'flex min-h-dvh items-center justify-center bg-background';
const CARD_CLASSES = 'w-full max-w-[420px] rounded-2xl bg-card px-8 py-10 shadow-[0_4px_24px_rgba(0,0,0,0.08)]';

/**
 * Forgot password page — entry point of the recovery flow.
 *
 * Flow:
 *   1. User clicks "Forgot password?" on /login → /forgot-password
 *   2. User submits their email
 *   3. Page POSTs to /api/auth/forgot-password (rate-limited, enumeration-safe:
 *      the API always answers { ok: true } whether or not the account exists)
 *   4. Success state shows a generic confirmation and links back to /login
 *
 * The emailed link points at /reset-password?token=xxx, which completes the flow.
 */
export default function ForgotPasswordPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<'form' | 'submitting' | 'success'>('form');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (status === 'submitting') return;

    setStatus('submitting');
    try {
      // The API is enumeration-safe by design: it returns { ok: true } for
      // unknown emails too, so the UI only ever shows the generic confirmation.
      await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim().toLowerCase() }),
      });
    } catch {
      // Swallow network errors as well — showing a failure would let an
      // attacker probe which addresses trigger which behaviour.
    } finally {
      setStatus('success');
    }
  };

  return (
    <div className={SCREEN_CLASSES}>
      <div className={CARD_CLASSES}>
        {status === 'success' ? (
          <div className="text-center">
            <h2 className="mb-2 text-xl font-bold text-foreground">Check your inbox</h2>
            <p className="mb-6 text-sm text-muted-foreground">
              If an account exists for <strong>{email}</strong>, we&apos;ve sent a link to reset your password.
              It may take a minute to arrive.
            </p>
            <button
              type="button"
              onClick={() => router.push(routes.login())}
              className="cursor-pointer rounded-btn border-0 bg-primary px-5 py-3 text-sm font-semibold text-white"
            >
              Back to login
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit}>
            <h2 className="mb-2 text-xl font-bold text-foreground">Forgot your password?</h2>
            <p className="mb-6 text-[13px] text-muted-foreground">
              Enter the email you signed up with and we&apos;ll send you a reset link.
            </p>

            <label htmlFor="forgot-password-email" className="mb-1.5 block text-[13px] font-semibold text-foreground">Email</label>
            <input
              id="forgot-password-email"
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="you@company.com"
              autoComplete="email"
              required
              autoFocus
              className="mb-6 w-full rounded-btn border border-border px-3.5 py-3 text-sm outline-none"
            />

            <button
              type="submit"
              disabled={status === 'submitting'}
              className={cn(
                'w-full rounded-btn border-0 py-3 text-sm font-semibold text-white',
                status === 'submitting' ? 'cursor-not-allowed bg-border' : 'cursor-pointer bg-primary',
              )}
            >
              {status === 'submitting' ? 'Sending…' : 'Send reset link'}
            </button>

            <button
              type="button"
              onClick={() => router.push(routes.login())}
              className="mx-auto mt-4 block cursor-pointer border-0 bg-transparent p-0 text-[13px] text-muted-foreground"
            >
              Back to login
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
