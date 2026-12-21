'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { ArrowRight, Landmark, Mail, FileSignature } from 'lucide-react';

import { routes } from '@/shared/navigation/routes';
import { formatDate, formatMoney } from '@/shared/utils/format';
import { useAuth } from '@/features/core/components/auth';
import { cn } from '@/lib/utils';
import { readApiMessage } from '../types';
import { StartTeamWorkspace } from './StartTeamWorkspace';

/** Shape of GET /api/talent/freelancer/home (see freelancer-home.service.ts). */
interface FreelancerHomeData {
  profile: {
    status: 'DRAFT' | 'PUBLISHED' | 'SUSPENDED';
    slug: string;
    professionalTitle: string | null;
    location: string | null;
    readinessIssues: string[];
  } | null;
  needsYou: Array<{
    kind: 'invitation' | 'offer';
    id: string;
    title: string;
    from: string;
    dueAt: string | null;
    amount: string | null;
    currency: string | null;
    href: string;
  }>;
  counts: { openProposals: number; activeContracts: number };
  money: { paid: string; held: string; currency: string } | null;
  payoutAccount: { bankName: string; accountNumberMasked: string } | null;
}

const CARD = 'rounded-xl border border-border bg-card p-4';
const STAT = 'flex min-h-[76px] flex-col justify-between rounded-xl border border-border bg-card px-3.5 py-3 no-underline text-foreground';
const LINK_BUTTON = 'inline-flex min-h-10 items-center gap-1.5 rounded-btn text-sm font-semibold text-primary no-underline';

/** Part of the day for the greeting, in the person's own time zone. */
function greeting(now: Date): string {
  const hour = now.getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

/**
 * A freelancer's home: where their profile stands, what waits on them,
 * their proposals and contracts, and the money paid and held for them.
 */
export function FreelancerHome() {
  const auth = useAuth();
  const [data, setData] = useState<FreelancerHomeData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const response = await fetch('/api/talent/freelancer/home');
      if (!response.ok) throw new Error(await readApiMessage(response));
      setData(await response.json());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load your home.');
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function publish() {
    setPublishing(true);
    setError(null);
    try {
      const response = await fetch('/api/talent/profile/publish', { method: 'POST' });
      if (!response.ok) throw new Error(await readApiMessage(response));
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not publish your profile.');
    } finally {
      setPublishing(false);
    }
  }

  const firstName = (auth.user?.name ?? '').split(' ')[0];

  if (!data) {
    return (
      <div className="mx-auto w-full max-w-[760px] px-4 py-6">
        {error ? (
          <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card p-4 text-sm">
            <span className="text-red">{error}</span>
            <button type="button" onClick={() => void load()} className="min-h-10 rounded-btn border border-border bg-card px-3 text-sm font-semibold">Try again</button>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Loading your home…</p>
        )}
      </div>
    );
  }

  const { profile, needsYou, counts, money, payoutAccount } = data;
  const isLive = profile?.status === 'PUBLISHED';
  const missing = profile?.readinessIssues.length ?? 0;

  return (
    <div className="mx-auto flex w-full max-w-[760px] flex-col gap-4 px-4 py-5 sm:py-7">
      <header>
        <p className="m-0 text-[13px] text-muted-foreground">{greeting(new Date())}</p>
        <h1 className="m-0 text-2xl font-extrabold tracking-[-0.02em] text-foreground">{firstName || 'Welcome'}</h1>
      </header>

      {error && <div role="alert" className="rounded-xl bg-red-soft px-3 py-2 text-[13px] text-red">{error}</div>}

      {/* Profile state: the one thing that decides whether clients can find them. */}
      <section className={CARD} aria-labelledby="home-profile-title">
        {!profile ? (
          <>
            <h2 id="home-profile-title" className="m-0 text-[15px] font-bold">Set up your professional profile</h2>
            <p className="mt-1 mb-2 text-[13px] text-muted-foreground">Clients find and invite you through it.</p>
            <Link href={routes.talentProfile()} className={LINK_BUTTON}>Start my profile <ArrowRight size={15} aria-hidden="true" /></Link>
          </>
        ) : isLive ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="home-profile-title" className="m-0 text-[15px] font-bold">Your profile is live</h2>
              <span className="rounded-full bg-green-soft px-2.5 py-1 text-xs font-bold text-green">In the directory</span>
            </div>
            <p className="mt-1 mb-1 text-[13px] text-muted-foreground">{[profile.professionalTitle, profile.location].filter(Boolean).join(' · ')}</p>
            <div className="flex flex-wrap gap-x-5">
              <Link href={routes.editTalentProfile()} className={LINK_BUTTON}>Edit profile</Link>
              <Link href={routes.talentProfessional(profile.slug)} className={LINK_BUTTON}>See it as clients do</Link>
            </div>
          </>
        ) : (
          <>
            <h2 id="home-profile-title" className="m-0 text-[15px] font-bold">Your profile isn't live yet</h2>
            <p className="mt-1 mb-2 text-[13px] text-muted-foreground">
              {missing > 0
                ? `Clients can't find you until it's published. ${missing} ${missing === 1 ? 'detail is' : 'details are'} still missing.`
                : "Everything needed is filled in. Publish it so clients can find you."}
            </p>
            {missing > 0 ? (
              <Link href={routes.editTalentProfile()} className={LINK_BUTTON}>Finish my profile <ArrowRight size={15} aria-hidden="true" /></Link>
            ) : (
              <button type="button" onClick={publish} disabled={publishing} className="min-h-10 cursor-pointer rounded-btn border-0 bg-primary px-4 text-sm font-bold text-primary-foreground">
                {publishing ? 'Publishing…' : 'Publish my profile'}
              </button>
            )}
          </>
        )}
      </section>

      <section aria-labelledby="home-needs-title" className="flex flex-col gap-2">
        <h2 id="home-needs-title" className="m-0 text-[15px] font-bold">Needs you</h2>
        {needsYou.length === 0 ? (
          <p className={cn(CARD, 'm-0 text-[13px] text-muted-foreground')}>
            Nothing waiting on you. New invitations and contract offers show up here, and we email you about them too.
          </p>
        ) : (
          <ul className="m-0 list-none overflow-hidden rounded-xl border border-border bg-card p-0">
            {needsYou.map((item) => {
              const Icon = item.kind === 'offer' ? FileSignature : Mail;
              const detail = [
                `From ${item.from}`,
                item.amount && item.currency ? formatMoney(item.amount, item.currency) : null,
                item.dueAt ? `answer by ${formatDate(item.dueAt)}` : null,
              ].filter(Boolean).join(' · ');
              return (
                <li key={`${item.kind}-${item.id}`} className="border-b border-border last:border-b-0">
                  <Link href={item.href} className="flex min-h-14 items-center gap-3 px-4 py-3 text-foreground no-underline hover:bg-muted">
                    <Icon size={18} className="shrink-0 text-primary" aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-xs font-bold text-primary">{item.kind === 'offer' ? 'Contract offer' : 'Invitation'}</span>
                      <span className="block truncate text-sm font-semibold">{item.title}</span>
                      <span className="block text-xs text-muted-foreground">{detail}</span>
                    </span>
                    <ArrowRight size={16} className="shrink-0 text-muted-foreground" aria-hidden="true" />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-label="Your work and pay" className="grid grid-cols-2 gap-2.5">
        <Link href={routes.talentOpportunities()} className={STAT}>
          <span className="text-xs text-muted-foreground">Proposals waiting</span>
          <strong className="text-[22px] font-extrabold">{counts.openProposals}</strong>
        </Link>
        <Link href={routes.talentEngagements()} className={STAT}>
          <span className="text-xs text-muted-foreground">Active contracts</span>
          <strong className="text-[22px] font-extrabold">{counts.activeContracts}</strong>
        </Link>
        <div className={STAT}>
          <span className="text-xs text-muted-foreground">Paid to you</span>
          <strong className="text-[22px] font-extrabold">{money ? formatMoney(money.paid, money.currency) : '—'}</strong>
        </div>
        <div className={STAT}>
          <span className="text-xs text-muted-foreground">Held for you</span>
          <strong className="text-[22px] font-extrabold">{money ? formatMoney(money.held, money.currency) : '—'}</strong>
        </div>
      </section>

      <section className={cn(CARD, 'flex flex-wrap items-center gap-3')} aria-labelledby="home-payout-title">
        <Landmark size={18} className="text-primary" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <h2 id="home-payout-title" className="m-0 text-xs font-normal text-muted-foreground">Payouts go to</h2>
          <p className="m-0 text-sm font-semibold">
            {payoutAccount ? `${payoutAccount.bankName} ${payoutAccount.accountNumberMasked}` : 'No bank account yet'}
          </p>
        </div>
        <Link href={routes.talentPayouts()} className={LINK_BUTTON}>{payoutAccount ? 'Change' : 'Add bank details'}</Link>
      </section>

      <p className="m-0 text-center text-[13px] text-muted-foreground">
        Need to run your own projects?{' '}
        <StartTeamWorkspace
          renderTrigger={(open) => (
            <button type="button" onClick={open} className="min-h-10 cursor-pointer border-0 bg-transparent p-0 font-semibold text-primary">
              Start a team workspace
            </button>
          )}
        />
      </p>
    </div>
  );
}
