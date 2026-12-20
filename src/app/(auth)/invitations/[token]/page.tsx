'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/features/core/components/auth';
import { AuthPageSkeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

/* Shared screen + card chrome for the three states below. */
const SCREEN_CLASSES = 'flex min-h-dvh items-center justify-center bg-background';
const CARD_CLASSES = 'w-full max-w-[420px] rounded-2xl bg-card px-8 py-10 text-center shadow-[0_4px_24px_rgba(0,0,0,0.08)]';
const EMOJI_CLASSES = 'mb-4 text-[32px]';
const HEADING_CLASSES = 'mb-2 text-xl font-bold';
const BODY_CLASSES = 'text-sm text-muted-foreground';

/**
 * Invitation accept/decline page — the recipient arrives here after
 * clicking the invitation link in their email.
 *
 * Flow:
 *   1. Recipient clicks email link → /invitations/:token
 *   2. Page fetches GET /api/invitations/:token (public — no auth needed)
 *   3. Shows workspace name + role + accept/decline buttons
 *   4. If not logged in → redirect to /login?redirect=/invitations/:token
 *   5. If logged in → accept or decline via POST /api/invitations/:token/accept
 */
export default function InvitationPage({ params }: { params: Promise<{ token: string }> }) {
  const router = useRouter();
  const auth = useAuth();
  const [token, setToken] = useState<string | null>(null);
  const [invitation, setInvitation] = useState<{
    workspace: { name: string };
    role: string;
    status: string;
    email: string;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [action, setAction] = useState<'idle' | 'accepting' | 'declining' | 'done'>('idle');
  const [error, setError] = useState('');

  useEffect(() => {
    (async () => {
      const { token } = await params;
      setToken(token);
      try {
        const res = await fetch(`/api/invitations/${token}`);
        const data = await res.json();
        if (res.ok) {
          setInvitation(data.invitation);
        } else {
          setError(data.error ?? 'Invitation not found');
        }
      } catch {
        setError('Network error');
      } finally {
        setLoading(false);
      }
    })();
  }, [params]);

  const handleAccept = async () => {
    setAction('accepting');
    try {
      const res = await fetch(`/api/invitations/${token}/accept`, { method: 'POST' });
      const data = await res.json();
      if (res.ok) {
        setAction('done');
        setTimeout(() => router.push('/projects'), 2000);
      } else {
        // If not authenticated, redirect to login.
        if (res.status === 401) {
          router.push(`/login?redirect=/invitations/${token}`);
        } else {
          setError(data.error ?? 'Failed to accept invitation');
          setAction('idle');
        }
      }
    } catch {
      setError('Network error');
      setAction('idle');
    }
  };

  const handleDecline = async () => {
    setAction('declining');
    try {
      const res = await fetch(`/api/invitations/${token}/decline`, { method: 'POST' });
      if (res.ok) {
        setAction('done');
        setTimeout(() => router.push('/login'), 2000);
      } else {
        if (res.status === 401) {
          router.push(`/login?redirect=/invitations/${token}`);
        } else {
          setError('Failed to decline');
          setAction('idle');
        }
      }
    } catch {
      setError('Network error');
      setAction('idle');
    }
  };

  if (loading) {
    return <AuthPageSkeleton />;
  }

  if (error && !invitation) {
    return (
      <div className={SCREEN_CLASSES}>
        <div className="max-w-[400px] text-center">
          <div className={EMOJI_CLASSES}>❌</div>
          <h2 className={cn(HEADING_CLASSES, 'text-foreground')}>Invitation unavailable</h2>
          <p className={cn(BODY_CLASSES, 'mb-5')}>{error}</p>
          <button onClick={() => router.push('/login')} className="cursor-pointer rounded-btn border-0 bg-primary px-5 py-2.5 text-sm font-semibold text-white">
            Go to login
          </button>
        </div>
      </div>
    );
  }

  if (action === 'done') {
    return (
      <div className={SCREEN_CLASSES}>
        <div className="text-center">
          <div className={EMOJI_CLASSES}>✅</div>
          <h2 className={cn(HEADING_CLASSES, 'text-green')}>Done!</h2>
          <p className={BODY_CLASSES}>Redirecting…</p>
        </div>
      </div>
    );
  }

  return (
    <div className={SCREEN_CLASSES}>
      <div className={CARD_CLASSES}>
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-linear-to-br from-[#FE8029] to-[#FF9F5A]">
          <div className="h-[18px] w-[18px] rounded-md bg-white" />
        </div>
        <h2 className={cn(HEADING_CLASSES, 'text-foreground')}>
          You're invited to Swifter Manager
        </h2>
        <p className={cn(BODY_CLASSES, 'mb-1')}>
          You've been invited to join
        </p>
        <p className="mb-1 text-lg font-semibold text-foreground">
          {invitation?.workspace?.name}
        </p>
        <p className="mb-6 text-[13px] uppercase tracking-[0.5px] text-muted-foreground">
          as {invitation?.role}
        </p>

        {error && (
          <div className="mb-4 rounded-lg bg-[#FEF2F2] px-3 py-2.5 text-[13px] text-red">
            {error}
            {error.includes('different email address') && invitation?.email && (
              <div className="mt-1.5 text-muted-foreground">
                This invitation is for <strong className="text-foreground">{invitation.email}</strong>.
                {auth.user?.email && (
                  <>
                    <br />You are signed in as <strong className="text-foreground">{auth.user.email}</strong>.
                  </>
                )}
              </div>
            )}
          </div>
        )}

        {invitation?.status !== 'PENDING' ? (
          <p className={BODY_CLASSES}>
            This invitation has already been {invitation?.status?.toLowerCase()}.
          </p>
        ) : (
          <div className="flex gap-3">
            <button
              onClick={handleAccept}
              disabled={action !== 'idle'}
              className={cn('flex-1 rounded-btn border-0 bg-primary p-3 text-sm font-semibold text-white', action !== 'idle' ? 'cursor-not-allowed' : 'cursor-pointer')}
            >
              {action === 'accepting' ? 'Accepting…' : 'Accept'}
            </button>
            <button
              onClick={handleDecline}
              disabled={action !== 'idle'}
              className={cn('flex-1 rounded-btn border border-border bg-transparent p-3 text-sm font-semibold text-muted-foreground', action !== 'idle' ? 'cursor-not-allowed' : 'cursor-pointer')}
            >
              {action === 'declining' ? 'Declining…' : 'Decline'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
