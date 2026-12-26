import type { Metadata } from 'next';
import { loadNudgeSummary } from '@/server/nudges/nudge-summary';
import { NudgeActionCard } from './NudgeActionCard';

/**
 * One-tap answer page, opened from an approval email or a push notification
 * on devices without notification buttons (iPhone).
 *
 * The page only SHOWS the request; the decision is a POST from the buttons,
 * so mail scanners that pre-open links cannot approve anything. No sign-in:
 * the signed token in the address is the credential (see action-token.ts).
 */
export const metadata: Metadata = {
  title: 'Answer a request — Swifter Manager',
  // Personal, token-bearing pages must never be indexed or cached by crawlers.
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

// Always read the live state: an answer given elsewhere must show here.
export const dynamic = 'force-dynamic';

export default async function NudgeActionPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const summary = await loadNudgeSummary(decodeURIComponent(token));
  return (
    <main className="flex min-h-dvh items-center justify-center bg-background px-4 py-10 text-foreground">
      <NudgeActionCard token={decodeURIComponent(token)} summary={summary} />
    </main>
  );
}
