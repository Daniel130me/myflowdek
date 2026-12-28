import type { Metadata } from 'next';
import { OfflineRetry } from './OfflineRetry';

export const metadata: Metadata = {
  title: 'You are offline',
  robots: { index: false, follow: false },
};

/**
 * Shown by the service worker when a page can't load without a connection.
 * Static and the same for everyone (it holds no account data), so the
 * worker can keep a copy safely.
 */
export default function OfflinePage() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-background px-5 text-foreground">
      <div className="w-full max-w-[420px] text-center">
        <img src="/icons/icon-192.png" alt="" width={64} height={64} className="mx-auto mb-5 rounded-2xl" />
        <h1 className="mb-2 text-xl font-bold">You&apos;re offline</h1>
        <p className="mb-6 text-sm text-muted-foreground">
          This page needs a connection. Pages you already have open keep working, and changes you make to tasks
          are sent as soon as you&apos;re back online.
        </p>
        <OfflineRetry />
      </div>
    </main>
  );
}
