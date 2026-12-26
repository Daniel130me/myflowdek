import type { Metadata } from 'next';
import Link from 'next/link';
import { Layers } from 'lucide-react';
import { verifyNudgeToken } from '@/server/nudges/action-token';
import { loadTokenCheckIn } from '@/server/check-ins/check-in.service';
import { routes } from '@/shared/navigation/routes';
import { TokenCheckIn } from './TokenCheckIn';

/**
 * One-tap morning check-in, opened from the push notification or the email.
 * No sign-in: the signed token in the address names the person and the day.
 */
export const metadata: Metadata = {
  title: 'Morning check-in — Swifter Manager',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

export const dynamic = 'force-dynamic';

export default async function CheckInPage({ params }: { params: Promise<{ token: string }> }) {
  const token = decodeURIComponent((await params).token);
  const checkIn = await loadTokenCheckIn(verifyNudgeToken(token));

  return (
    <main className="flex min-h-dvh justify-center bg-background px-4 py-10 text-foreground">
      <div className="w-full max-w-[520px]">
        <div className="mb-5 flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-primary"><Layers size={13} color="#FFFFFF" /></div>
          <span className="text-sm font-extrabold tracking-[-0.2px]">Swifter Manager</span>
        </div>
        {!checkIn ? (
          <>
            <h1 className="mb-2 text-xl font-extrabold">This check-in link no longer works</h1>
            <p className="mb-5 text-sm text-muted-foreground">It may have expired. You can still check in from your Today page.</p>
            <Link href={routes.today()} className="inline-flex min-h-11 items-center rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground">Open Today</Link>
          </>
        ) : checkIn.tasks.length === 0 ? (
          <>
            <h1 className="mb-2 text-xl font-extrabold">Nothing to check in on</h1>
            <p className="text-sm text-muted-foreground">You have no open tasks right now. Enjoy the day.</p>
          </>
        ) : (
          <>
            <h1 className="mb-1 text-xl font-extrabold">Good morning{checkIn.name ? `, ${checkIn.name}` : ''}</h1>
            <p className="mb-5 text-sm text-muted-foreground">How are these going? One tap each.</p>
            <TokenCheckIn token={token} tasks={checkIn.tasks} />
          </>
        )}
      </div>
    </main>
  );
}
