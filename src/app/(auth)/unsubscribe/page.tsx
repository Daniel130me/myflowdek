'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { readApiMessage } from '@/features/talent/types';
import { routes } from '@/shared/navigation/routes';

/**
 * Opened from the "Unsubscribe" link in an optional email. Asks before
 * unsubscribing, so a mail scanner opening the link changes nothing.
 */
export default function UnsubscribePage() {
  const [token, setToken] = useState<string | null>(null);
  const [state, setState] = useState<'ready' | 'working' | 'done' | 'error'>('ready');
  const [message, setMessage] = useState('');

  useEffect(() => {
    setToken(new URLSearchParams(window.location.search).get('token'));
  }, []);

  const unsubscribe = async () => {
    if (!token) return;
    setState('working');
    try {
      const res = await fetch(`/api/email/unsubscribe?token=${encodeURIComponent(token)}`, { method: 'POST' });
      if (!res.ok) throw new Error(await readApiMessage(res));
      const { label } = await res.json();
      setMessage(`You won't get ${String(label).toLowerCase()} emails any more.`);
      setState('done');
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : 'That did not work.');
      setState('error');
    }
  };

  return (
    <div className="flex min-h-dvh items-center justify-center bg-background px-4">
      <div className="w-full max-w-[420px] rounded-2xl bg-card px-8 py-10 text-center shadow-[0_4px_24px_rgba(0,0,0,0.08)]">
        {state === 'done' ? (
          <>
            <h1 className="mb-2 text-xl font-bold">Unsubscribed</h1>
            <p className="mb-6 text-sm text-muted-foreground">{message} You can turn them back on in Settings.</p>
          </>
        ) : (
          <>
            <h1 className="mb-2 text-xl font-bold">Unsubscribe from these emails?</h1>
            <p className="mb-6 text-sm text-muted-foreground">
              {token ? 'Account and security emails, such as password resets, will still arrive.' : 'This link is missing its code. Open it again from the email.'}
            </p>
            {state === 'error' && <p role="alert" className="mb-4 text-sm text-red">{message}</p>}
            {token && (
              <button
                type="button"
                onClick={unsubscribe}
                disabled={state === 'working'}
                className="mb-4 min-h-11 w-full cursor-pointer rounded-btn border-0 bg-primary text-sm font-semibold text-white disabled:opacity-60"
              >
                {state === 'working' ? 'Unsubscribing…' : 'Unsubscribe'}
              </button>
            )}
          </>
        )}
        <Link href={routes.settings()} className="text-sm font-semibold text-primary no-underline">Choose your emails in Settings</Link>
      </div>
    </div>
  );
}
