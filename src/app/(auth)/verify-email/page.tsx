'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { cn } from '@/lib/utils';

/* Shared screen + card chrome for the three states below. */
const SCREEN_CLASSES = 'flex min-h-dvh items-center justify-center bg-background';
const CARD_CLASSES = 'w-full max-w-[420px] rounded-2xl bg-card px-8 py-10 text-center shadow-[0_4px_24px_rgba(0,0,0,0.08)]';
const EMOJI_CLASSES = 'mb-4 text-[32px]';
const HEADING_CLASSES = 'mb-2 text-xl font-bold';
const BODY_CLASSES = 'text-sm text-muted-foreground';
const CTA_CLASSES = 'cursor-pointer rounded-btn border-0 bg-primary px-5 py-2.5 text-sm font-semibold text-white';

/**
 * Email verification page — the user arrives here after clicking the
 * verification link in their email. The token is in the URL query string.
 *
 * Flow:
 *   1. User clicks email link → /verify-email?token=xxx
 *   2. Page auto-submits the token to POST /api/auth/verify-email
 *   3. On success → redirect to /login with a success message
 *   4. On failure → show error + "resend" button
 */
export default function VerifyEmailPage() {
  const router = useRouter();
  const [status, setStatus] = useState<'verifying' | 'success' | 'error'>('verifying');
  const [errorMessage, setErrorMessage] = useState('');
  const [resendEmail, setResendEmail] = useState('');
  const [resendState, setResendState] = useState<'idle' | 'sending' | 'sent'>('idle');

  useEffect(() => {
    const token = new URLSearchParams(window.location.search).get('token');
    if (!token) {
      setStatus('error');
      setErrorMessage('No verification token found in the URL.');
      return;
    }

    (async () => {
      try {
        const res = await fetch('/api/auth/verify-email', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token }),
        });
        const data = await res.json();
        if (res.ok) {
          setStatus('success');
          setTimeout(() => router.push('/login?verified=true'), 3000);
        } else {
          setStatus('error');
          setErrorMessage(data.error ?? 'Verification failed.');
        }
      } catch {
        setStatus('error');
        setErrorMessage('Network error. Please try again.');
      }
    })();
  }, [router]);

  // Resend from the error panel. The endpoint is public, rate-limited and
  // enumeration-safe (always answers ok), so the confirmation copy stays
  // generic no matter what address was typed (audit Table 7.1 — expired
  // token users were stranded with only a "Go to login" button).
  const handleResend = async () => {
    if (!resendEmail.trim()) return;
    setResendState('sending');
    try {
      await fetch('/api/auth/resend-verification', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: resendEmail.trim().toLowerCase() }),
      });
    } catch {
      // The generic confirmation below is truthful for network failures too:
      // the endpoint may have gone through before the connection dropped.
    }
    setResendState('sent');
  };

  return (
    <div className={SCREEN_CLASSES}>
      <div className={CARD_CLASSES}>
        {status === 'verifying' && (
          <>
            <div className={EMOJI_CLASSES}>⏳</div>
            <h2 className={cn(HEADING_CLASSES, 'text-foreground')}>Verifying your email…</h2>
            <p className={BODY_CLASSES}>Please wait a moment.</p>
          </>
        )}
        {status === 'success' && (
          <>
            <div className={EMOJI_CLASSES}>✅</div>
            <h2 className={cn(HEADING_CLASSES, 'text-green')}>Email verified!</h2>
            <p className={BODY_CLASSES}>Redirecting you to login…</p>
          </>
        )}
        {status === 'error' && (
          <>
            <div className={EMOJI_CLASSES}>❌</div>
            <h2 className={cn(HEADING_CLASSES, 'text-red')}>Verification failed</h2>
            <p className={cn(BODY_CLASSES, 'mb-5')}>{errorMessage}</p>
            {resendState === 'sent' ? (
              <p className="mb-4 rounded-btn border border-border bg-gray-wash px-3.5 py-3 text-[13.5px] text-muted-foreground">
                If that address needs verification, a new link is on its way. Check your inbox.
              </p>
            ) : (
              <div className="mb-4 flex gap-2">
                <input
                  type="email"
                  placeholder="you@company.com"
                  aria-label="Email address"
                  value={resendEmail}
                  onChange={e => setResendEmail(e.target.value)}
                  className="min-h-11 min-w-0 flex-1 rounded-btn border border-border px-3 py-2.5 text-sm outline-none"
                />
                <button
                  onClick={handleResend}
                  disabled={resendState === 'sending' || !resendEmail.trim()}
                  className={cn(
                    'min-h-11 shrink-0 rounded-btn border-0 px-3.5 py-2.5 text-[13.5px] font-semibold text-white',
                    resendEmail.trim() ? 'cursor-pointer bg-primary' : 'cursor-not-allowed bg-border',
                  )}
                >
                  {resendState === 'sending' ? 'Sending…' : 'Resend'}
                </button>
              </div>
            )}
            <button
              onClick={() => router.push('/login')}
              className={CTA_CLASSES}
            >
              Go to login
            </button>
          </>
        )}
      </div>
    </div>
  );
}
