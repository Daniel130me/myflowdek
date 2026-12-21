import { Prisma } from '@prisma/client';
import { db } from '@/server/db/client';
import { routes } from '@/shared/navigation/routes';
import { DEFAULT_PAYMENT_CURRENCY } from '@/shared/payments/currency';
import { getPublishReadinessIssues } from './profile.service';
import { safeProfessionalProfileSelect } from './profile.select';

/**
 * Everything a freelancer's home page shows, gathered in one round of
 * parallel queries (no per-item lookups), so the page makes one request.
 *
 * "Needs you" lists only what waits on the freelancer: pending invitations
 * and contract offers. Money sums are per state so the page can say what was
 * paid out and what is held for them.
 */

/** How many waiting items the home page lists before linking to the full page. */
export const FREELANCER_HOME_NEEDS_YOU_LIMIT = 5;

/** Engagement states that count as current work. */
const ACTIVE_ENGAGEMENT_STATUSES = ['ACTIVE', 'WORK_SUBMITTED', 'DISPUTED'] as const;
/** Proposal states a client has not answered yet. */
const OPEN_PROPOSAL_STATUSES = ['SUBMITTED', 'SHORTLISTED'] as const;
/** Funded money that has not reached the freelancer yet. */
const HELD_PAYMENT_STATES = ['FUNDED', 'RELEASE_PENDING'] as const;

export type NeedsYouItem = {
  kind: 'invitation' | 'offer';
  id: string;
  title: string;
  from: string;
  /** ISO date the item must be answered by, when it has one. */
  dueAt: string | null;
  /** Amount and currency for offers; null for invitations without a budget. */
  amount: string | null;
  currency: string | null;
  href: string;
};

export async function getFreelancerHome(userId: string) {
  const profile = await db.professionalProfile.findUnique({
    where: { userId },
    select: safeProfessionalProfileSelect,
  });

  if (!profile) {
    return { profile: null, needsYou: [] as NeedsYouItem[], counts: { openProposals: 0, activeContracts: 0 }, money: null, payoutAccount: null };
  }

  const now = new Date();
  const [invitations, offers, openProposals, activeContracts, moneyByState, payoutAccount] = await Promise.all([
    db.talentInvitation.findMany({
      // Expired-but-unmarked invitations are left out rather than updated here:
      // a read should not write, and the invitations page expires them.
      where: { professionalProfileId: profile.id, status: 'PENDING', expiresAt: { gt: now } },
      orderBy: { expiresAt: 'asc' },
      take: FREELANCER_HOME_NEEDS_YOU_LIMIT,
      select: {
        id: true, expiresAt: true, proposedBudget: true, currency: true,
        task: { select: { name: true } },
        invitedBy: { select: { name: true } },
      },
    }),
    db.engagement.findMany({
      where: { professionalProfileId: profile.id, status: 'AWAITING_PROFESSIONAL_ACCEPTANCE' },
      orderBy: { updatedAt: 'desc' },
      take: FREELANCER_HOME_NEEDS_YOU_LIMIT,
      select: { id: true, title: true, agreedPrice: true, currency: true, clientUser: { select: { name: true } } },
    }),
    db.talentProposal.count({ where: { professionalProfileId: profile.id, status: { in: [...OPEN_PROPOSAL_STATUSES] } } }),
    db.engagement.count({ where: { professionalProfileId: profile.id, status: { in: [...ACTIVE_ENGAGEMENT_STATUSES] } } }),
    db.engagementPayment.groupBy({
      by: ['state', 'currency'],
      where: { engagement: { professionalProfileId: profile.id }, state: { in: ['RELEASED', ...HELD_PAYMENT_STATES] } },
      _sum: { netAmount: true },
    }),
    db.professionalPaymentAccount.findFirst({
      where: { professionalProfileId: profile.id },
      orderBy: { createdAt: 'desc' },
      select: { bankName: true, accountNumberMasked: true },
    }),
  ]);

  const needsYou: NeedsYouItem[] = [
    ...offers.map((offer): NeedsYouItem => ({
      kind: 'offer',
      id: offer.id,
      title: offer.title,
      from: offer.clientUser.name ?? 'A Swifter Manager client',
      dueAt: null,
      amount: offer.agreedPrice.toString(),
      currency: offer.currency,
      href: routes.talentEngagement(offer.id),
    })),
    ...invitations.map((invitation): NeedsYouItem => ({
      kind: 'invitation',
      id: invitation.id,
      title: invitation.task.name,
      from: invitation.invitedBy.name ?? 'A Swifter Manager team',
      dueAt: invitation.expiresAt.toISOString(),
      amount: invitation.proposedBudget?.toString() ?? null,
      currency: invitation.currency,
      href: routes.talentInvitations(),
    })),
  ].slice(0, FREELANCER_HOME_NEEDS_YOU_LIMIT);

  return {
    profile: {
      status: profile.status,
      slug: profile.slug,
      professionalTitle: profile.professionalTitle,
      location: profile.location,
      readinessIssues: getPublishReadinessIssues(profile),
    },
    needsYou,
    counts: { openProposals, activeContracts },
    money: summariseMoney(moneyByState),
    payoutAccount,
  };
}

/**
 * Paid and held totals in the payout currency. Payments are only ever made
 * in one currency today; if more are added, amounts in other currencies are
 * left out rather than added together wrongly.
 */
function summariseMoney(rows: Array<{ state: string; currency: string; _sum: { netAmount: Prisma.Decimal | null } }>) {
  let paid = new Prisma.Decimal(0);
  let held = new Prisma.Decimal(0);
  for (const row of rows) {
    if (row.currency !== DEFAULT_PAYMENT_CURRENCY) continue;
    const amount = row._sum.netAmount ?? new Prisma.Decimal(0);
    if (row.state === 'RELEASED') paid = paid.plus(amount);
    else held = held.plus(amount);
  }
  return { paid: paid.toString(), held: held.toString(), currency: DEFAULT_PAYMENT_CURRENCY };
}
