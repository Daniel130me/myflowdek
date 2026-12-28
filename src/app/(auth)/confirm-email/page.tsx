'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { signOut } from 'next-auth/react';
import { readApiMessage } from '@/features/talent/types';
import { routes } from '@/shared/navigation/routes';
import { clearOutbox } from '@/features/pwa/outbox';

/**
 * Opened from the link sent to a new email address. Confirms the change,
 * then signs this browser out: the account now signs in with the new email,
 * and every session was ended on the server.
 */
export default function ConfirmEmailChangePage() {
  const [state, setState] = useState<{ status: 'working' } | { status: 'done'; email: string } | { status: 'error'; message: string }>({ status: 'working' });

  useEffect(() => {
    const token = new URLSearchParams(window.location.search).get('token');
    if (!token) {
      setState({ status: 'error', message: 'This link is missing its code. Open it again from the email.' });
      return;
    }
    (async () => {
      try {
        const res = await fetch('/api/auth/confirm-email-change', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token }),
        });
        if (!res.ok) throw new Error(await readApiMessage(res));
        const { email } = await res.json();
        // Old sessions no longer work; clear this one quietly.
        await clearOutbox();
        await signOut({ redirect: false }).catch(() => undefined);
        setState({ status: 'done', email });
      } catch (reason) {
        setState({ status: 'error', message: reason instanceof Error ? reason.message : 'This link did not work.' });
      }
    })();
  }, []);

  return (
    <div className="flex min-h-dvh items-center justify-center bg-background px-4">
      <div className="w-full max-w-[420px] rounded-2xl bg-card px-8 py-10 text-center shadow-[0_4px_24px_rgba(0,0,0,0.08)]">
        {state.status === 'working' && <p className="text-sm text-muted-foreground">Confirming your new email…</p>}
        {state.status === 'done' && (
          <>
            <h1 className="mb-2 text-xl font-bold">Email changed</h1>
            <p className="mb-6 text-sm text-muted-foreground">Sign in with {state.email} from now on.</p>
            <Link href={routes.login()} className="inline-block rounded-btn bg-primary px-5 py-2.5 text-sm font-semibold text-white no-underline">Sign in</Link>
          </>
        )}
        {state.status === 'error' && (
          <>
            <h1 className="mb-2 text-xl font-bold">That didn&apos;t work</h1>
            <p className="mb-6 text-sm text-muted-foreground">{state.message}</p>
            <Link href={routes.login()} className="inline-block rounded-btn bg-primary px-5 py-2.5 text-sm font-semibold text-white no-underline">Go to sign in</Link>
          </>
        )}
      </div>
    </div>
  );
}
