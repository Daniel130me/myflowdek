import crypto from 'crypto';
import { Prisma, type PaymentState } from '@prisma/client';
import { db } from '@/server/db/client';
import { APP_BASE_URL } from '@/server/email/constants';
import { ServiceError } from '@/server/http/errors';
import {
  DEFAULT_PLATFORM_FEE_PERCENT,
  platformSettings,
  type PlatformSettingsService,
} from '@/server/settings/platform-settings';
import { decryptCredential, encryptCredential } from '@/server/storage/crypto';
import { DEFAULT_PAYMENT_CURRENCY } from '@/shared/payments/currency';
import { routes } from '@/shared/navigation/routes';
import { formatMoney } from '@/shared/utils/format';
import {
  PaymentProviderError,
  type MarketplacePaymentProvider,
  type PayoutBank,
  type ProviderTransferStatus,
  type ProviderWebhookEvent,
} from './payment.provider';
import { defaultPaymentProviders, type PaymentProviderSet } from './payment-providers';
import { ConnectPaymentAccountInput, InitializePaymentInput, RequestRefundInput } from './payment.schemas';
import {
  deliverTalentEmails,
  recordTalentNotice,
  runWithTalentNotices,
  type PendingTalentEmail,
  type TalentNotice,
} from './talent-notifications';

/*
 * Escrow model
 * ------------
 * The client pays a milestone (or the whole contract) up front. The money
 * sits in the platform's balance with the payment provider ("held") and
 * moves only through one of these doors:
 *
 *   release  -> the professional, when the client approves the work
 *               (or a platform admin decides a dispute for them)
 *   refund   -> the client, when the professional returns it, when the
 *               client cancels before any work was submitted, or when a
 *               platform admin decides a dispute for the client
 *
 * Once work is submitted the client can no longer take the money back on
 * their own; they open a dispute instead, and while a contract is in
 * dispute only the client's release (paying the professional) is allowed.
 */

/** Payment states in which client money is held for this contract. */
export const HELD_PAYMENT_STATES = ['FUNDED', 'RELEASE_PENDING', 'REFUND_PENDING'] as const satisfies readonly PaymentState[];

/** Milestone states in which no work has been handed in yet. */
const MILESTONE_STATES_BEFORE_SUBMISSION = new Set(['PENDING', 'CANCELLED']);

/**
 * Bank lists change rarely (a new bank a few times a year), so one provider
 * call a day per provider and currency is plenty and keeps the form fast.
 */
export const PAYOUT_BANK_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

/** Shown when no provider is set up on this server, or the recorded one no longer is. */
const PAYMENTS_UNAVAILABLE_MESSAGE = "Payments aren't available right now. Please try again later.";
const BANK_LIST_UNAVAILABLE_MESSAGE = "We couldn't load the list of banks just now. Please try again in a moment.";

/** Shown on payouts; kept short because some providers cap the narration. */
const PAYOUT_NARRATION = 'Swifter Manager contract payout';

/** Query param on the contract page after the payer comes back from checkout. */
export const PAYMENT_RETURN_QUERY = 'payment=returned';

/**
 * Our own payment and payout references: unique, lowercase and within every
 * provider's rules (Paystack allows 16–50 characters of a-z, 0-9, - and _).
 */
function newReference(kind: 'pay' | 'payout'): string {
  return `swm-${kind}-${crypto.randomBytes(10).toString('hex')}`;
}

/**
 * The platform's fee on each payment, in percent: set on the admin page,
 * else PLATFORM_FEE_PERCENTAGE on the server, else the default (2%).
 * Single source of truth: the browser always receives it from here.
 */
export async function getPlatformFeePercentage(settings: PlatformSettingsService = platformSettings): Promise<number> {
  return (await settings.resolve()).platformFeePercent ?? DEFAULT_PLATFORM_FEE_PERCENT;
}

/** The engagement fields a payment notice needs (who to tell, what it's for). */
const paymentNoticeEngagementSelect = {
  id: true,
  title: true,
  status: true,
  clientUserId: true,
  professionalProfile: { select: { userId: true } },
} satisfies Prisma.EngagementSelect;

type PaymentNoticeEngagement = Prisma.EngagementGetPayload<{ select: typeof paymentNoticeEngagementSelect }>;

/** A held payment with what releasing or refunding it needs. */
const heldPaymentInclude = {
  engagement: {
    select: {
      ...paymentNoticeEngagementSelect,
      professionalProfileId: true,
      professionalProfile: {
        select: {
          userId: true,
          user: { select: { name: true } },
          paymentAccounts: { where: { isVerified: true }, orderBy: { createdAt: 'desc' }, take: 1 },
        },
      },
    },
  },
  milestone: { select: { status: true } },
} satisfies Prisma.EngagementPaymentInclude;

export type HeldPayment = Prisma.EngagementPaymentGetPayload<{ include: typeof heldPaymentInclude }>;

/**
 * Whether the client may take held money back without the professional or
 * an admin: only before any work was submitted, and never during a dispute.
 */
export function clientMayRefundDirectly(payment: Pick<HeldPayment, 'milestone'> & { engagement: { status: string } }): boolean {
  if (payment.engagement.status === 'DISPUTED') return false;
  if (payment.milestone) return MILESTONE_STATES_BEFORE_SUBMISSION.has(payment.milestone.status);
  return payment.engagement.status === 'ACTIVE';
}

export class PaymentService {
  private bankCache = new Map<string, { banks: PayoutBank[]; expiresAt: number }>();

  constructor(
    private providers: PaymentProviderSet = defaultPaymentProviders,
    private now: () => number = Date.now,
  ) {}

  /** The provider for new checkouts and payout accounts. */
  private async activeProvider(): Promise<MarketplacePaymentProvider> {
    const provider = await this.providers.active();
    if (!provider) throw new ServiceError(PAYMENTS_UNAVAILABLE_MESSAGE, 503);
    return provider;
  }

  /** The provider a stored payment or account belongs to. */
  private async providerFor(id: string): Promise<MarketplacePaymentProvider> {
    const provider = await this.providers.get(id);
    if (!provider) throw new ServiceError(PAYMENTS_UNAVAILABLE_MESSAGE, 503);
    return provider;
  }

  /**
   * Banks a professional can be paid into, from the active provider. Cached
   * per provider and currency; a failure is reported as 502 and never
   * cached, so the next request tries again.
   */
  async listPayoutBanks(currency: string = DEFAULT_PAYMENT_CURRENCY): Promise<PayoutBank[]> {
    const provider = await this.providers.active();
    if (!provider) {
      console.error('[payments] bank list failed: no payment provider is configured');
      throw new ServiceError(BANK_LIST_UNAVAILABLE_MESSAGE, 502);
    }
    return this.banksFrom(provider, currency);
  }

  private async banksFrom(provider: MarketplacePaymentProvider, currency: string): Promise<PayoutBank[]> {
    const cacheKey = `${provider.id}:${currency}`;
    const cached = this.bankCache.get(cacheKey);
    if (cached && cached.expiresAt > this.now()) return cached.banks;

    let banks: PayoutBank[];
    try {
      banks = await provider.listPayoutBanks(currency);
    } catch (error) {
      console.error('[payments] bank list failed:', error instanceof Error ? error.message : error);
      throw new ServiceError(BANK_LIST_UNAVAILABLE_MESSAGE, 502);
    }
    this.bankCache.set(cacheKey, { banks, expiresAt: this.now() + PAYOUT_BANK_CACHE_TTL_MS });
    return banks;
  }

  /**
   * Connects / saves a professional's payout bank account with the active
   * provider, which confirms it with the bank.
   */
  async saveProfessionalPaymentAccount(userId: string, input: ConnectPaymentAccountInput) {
    const profile = await db.professionalProfile.findUnique({
      where: { userId },
      select: { id: true, user: { select: { name: true } } },
    });

    if (!profile) {
      throw new ServiceError('Professional profile not found. Please create a profile first.', 404);
    }

    const provider = await this.activeProvider();

    // The bank must be one the provider can pay into; its name comes from
    // the provider's list, never from the client.
    const bank = (await this.banksFrom(provider, input.currency)).find(({ code }) => code === input.bankCode);
    if (!bank) {
      throw new ServiceError('Choose your bank from the list.', 400);
    }

    let registered;
    try {
      registered = await provider.registerPayoutAccount({
        accountNumber: input.accountNumber,
        bankCode: bank.code,
        holderName: profile.user.name || 'Professional Contractor',
        currency: input.currency,
      });
    } catch (error) {
      console.error('[payments] payout account failed:', error instanceof Error ? error.message : error);
      throw new ServiceError(
        "The bank couldn't confirm this account. Check the account number and bank, then try again.",
        422,
      );
    }

    // Kept only for providers that need it at payout time, and then encrypted.
    const accountNumberEncrypted = registered.needsAccountNumberForPayout ? encryptCredential(input.accountNumber) : null;

    const paymentAccount = await db.professionalPaymentAccount.upsert({
      where: { accountCode: registered.accountCode },
      create: {
        professionalProfileId: profile.id,
        provider: provider.id,
        accountCode: registered.accountCode,
        accountNumberMasked: registered.accountNumberMasked,
        accountNumberEncrypted,
        bankName: bank.name,
        bankCode: bank.code,
        currency: input.currency,
        isVerified: true,
      },
      update: {
        accountNumberMasked: registered.accountNumberMasked,
        accountNumberEncrypted,
        bankName: bank.name,
        bankCode: bank.code,
        currency: input.currency,
        isVerified: true,
      },
      select: payoutAccountPublicSelect,
    });

    // The account holder's name is shown once so the person can confirm the
    // money goes to them. It is not stored: the bank stays the source of it.
    return { ...paymentAccount, accountName: registered.accountName };
  }

  /** The professional's current payout bank account (never the stored number). */
  async getProfessionalPaymentAccount(userId: string) {
    return db.professionalPaymentAccount.findFirst({
      where: { professionalProfile: { userId } },
      orderBy: { createdAt: 'desc' },
      select: payoutAccountPublicSelect,
    });
  }

  /**
   * Client starts paying a milestone (or the whole contract) into escrow.
   */
  async initializeEngagementPayment(
    clientUserId: string,
    engagementId: string,
    input: InitializePaymentInput
  ) {
    const engagement = await db.engagement.findUnique({
      where: { id: engagementId },
      include: {
        milestones: true,
      },
    });

    if (!engagement) {
      throw new ServiceError('Engagement contract not found', 404);
    }

    if (engagement.clientUserId !== clientUserId) {
      throw new ServiceError('Only the client or contract manager can fund this engagement', 403);
    }
    if (engagement.status !== 'ACTIVE') {
      throw new ServiceError('Only an active engagement can be funded.', 409);
    }
    if (engagement.currency !== 'NGN' || input.currency !== engagement.currency) {
      throw new ServiceError('The initial payment launch supports NGN engagements only.', 400);
    }

    let targetMilestone = null;
    if (input.milestoneId) {
      targetMilestone = engagement.milestones.find((m) => m.id === input.milestoneId);
      if (!targetMilestone) {
        throw new ServiceError('Milestone not found for this engagement', 404);
      }
    }

    const trustedAmount = targetMilestone?.amount ?? engagement.agreedPrice;
    if (input.amount != null && !new Prisma.Decimal(input.amount).equals(trustedAmount)) {
      throw new ServiceError('The payment amount must match the server-calculated contract amount.', 400);
    }

    const existingPayment = await db.engagementPayment.findFirst({
      where: {
        engagementId,
        milestoneId: input.milestoneId ?? null,
        state: { notIn: ['FAILED', 'REFUNDED'] },
      },
      select: { id: true },
    });
    if (existingPayment) {
      throw new ServiceError('A payment already exists for this contract or milestone.', 409);
    }

    const provider = await this.activeProvider();
    const feePercent = await getPlatformFeePercentage();
    const grossAmount = trustedAmount;
    const platformFee = grossAmount.mul(feePercent).div(100).toDecimalPlaces(2);
    const netAmount = grossAmount.minus(platformFee);

    const user = await db.user.findUnique({
      where: { id: clientUserId },
      select: { email: true, name: true },
    });
    if (!user?.email) {
      throw new ServiceError('Add an email address to your account before paying.', 409);
    }

    const reference = newReference('pay');
    let checkout;
    try {
      checkout = await provider.initializeCheckout({
        reference,
        engagementId,
        milestoneId: input.milestoneId,
        amount: grossAmount.toNumber(),
        currency: engagement.currency,
        clientEmail: user.email,
        clientName: user.name || undefined,
        returnUrl: `${APP_BASE_URL}${routes.talentEngagement(engagementId)}?${PAYMENT_RETURN_QUERY}`,
      });
    } catch (error) {
      console.error('[payments] checkout failed:', error instanceof Error ? error.message : error);
      throw new ServiceError('The payment provider could not start checkout. Please try again.', 502);
    }

    const payment = await db.$transaction(async (tx) => {
      const createdPayment = await tx.engagementPayment.create({
        data: {
          engagementId,
          milestoneId: input.milestoneId || null,
          amount: grossAmount,
          platformFee,
          netAmount,
          currency: engagement.currency,
          state: 'FUNDING_PENDING',
          provider: provider.id,
          providerReference: reference,
        },
      });

      await tx.paymentTransaction.create({
        data: {
          engagementPaymentId: createdPayment.id,
          type: 'FUNDING',
          amount: grossAmount,
          currency: engagement.currency,
          status: 'PENDING',
          providerReference: reference,
        },
      });

      return createdPayment;
    });

    return {
      payment,
      checkoutUrl: checkout.checkoutUrl,
      transactionReference: reference,
      feeBreakdown: {
        grossAmount: grossAmount.toNumber(),
        platformFee: platformFee.toNumber(),
        feePercentage: feePercent,
        netContractorPayout: netAmount.toNumber(),
      },
    };
  }

  /**
   * A webhook from one provider. The provider verifies it; each event is
   * claimed once (in the same transaction as its changes) so repeated or
   * concurrent deliveries are harmless.
   */
  async handleWebhookEvent(providerId: string, rawBody: string, headers: Headers) {
    const provider = await this.providers.get(providerId);
    if (!provider) throw new ServiceError('This payment provider is not set up.', 404);

    let event: ProviderWebhookEvent | null;
    try {
      event = await provider.parseWebhook(rawBody, headers);
    } catch (error) {
      // The provider's API couldn't confirm the event; it will retry.
      console.error('[payments] webhook check failed:', error instanceof Error ? error.message : error);
      throw new ServiceError('Could not confirm the event with the payment provider.', 502);
    }
    if (!event) throw new ServiceError('Invalid webhook signature', 401);

    const confirmed = event;
    const emails: Array<PendingTalentEmail | null> = [];
    const processed = await db.$transaction(async (tx) => {
      const claimed = await tx.paymentWebhookEvent.createMany({
        data: {
          provider: provider.id,
          providerEventId: `${provider.id}:${confirmed.eventKey}`,
          eventType: confirmed.eventType,
          payload: JSON.parse(rawBody),
          processedAt: new Date(),
        },
        skipDuplicates: true,
      });
      if (claimed.count === 0) return false;

      if (confirmed.kind === 'charge_succeeded') {
        emails.push(await this.applyFunding(tx, provider.id, confirmed));
      } else if (confirmed.kind === 'transfer_succeeded' || confirmed.kind === 'transfer_failed') {
        const payout = await tx.professionalPayout.findUnique({
          where: { providerReference: confirmed.reference },
          select: { engagementPaymentId: true },
        });
        if (payout) {
          emails.push(...await this.applyTransferOutcome(
            tx,
            payout.engagementPaymentId,
            confirmed.reference,
            confirmed.kind === 'transfer_succeeded' ? 'SUCCESS' : 'FAILED',
          ));
        }
      }
      return true;
    });

    // Sent only after the changes are committed (a rolled-back webhook emails nobody).
    await deliverTalentEmails(emails);
    return { status: processed ? 'success' : 'already_processed' };
  }

  /** A confirmed charge: the payment is now held. Mismatches roll the event back for a retry. */
  private async applyFunding(
    tx: Prisma.TransactionClient,
    providerId: string,
    event: Extract<ProviderWebhookEvent, { kind: 'charge_succeeded' }>,
  ): Promise<PendingTalentEmail | null> {
    const payment = await tx.engagementPayment.findUnique({
      where: { providerReference: event.reference },
      include: { engagement: { select: paymentNoticeEngagementSelect } },
    });
    // A reference we didn't issue, or one issued through another provider.
    if (!payment || payment.provider !== providerId) return null;

    if (event.amount == null) {
      throw new ServiceError('Webhook funding amount must be a positive amount.', 400);
    }
    if (!new Prisma.Decimal(event.amount).equals(payment.amount)) {
      throw new ServiceError('Webhook amount does not match the initialized payment.', 400);
    }
    if (event.currency !== payment.currency) {
      throw new ServiceError('Webhook currency does not match the initialized payment.', 400);
    }

    const funded = await tx.engagementPayment.updateMany({
      where: { id: payment.id, state: 'FUNDING_PENDING' },
      data: { state: 'FUNDED', fundedAt: new Date() },
    });
    if (funded.count === 0) return null;

    await tx.paymentTransaction.updateMany({
      where: { engagementPaymentId: payment.id, type: 'FUNDING', status: 'PENDING' },
      data: { status: 'SUCCESS' },
    });

    await tx.engagementActivity.create({
      data: {
        engagementId: payment.engagementId,
        authorId: payment.engagement.clientUserId,
        type: 'PAYMENT_FUNDED',
        description: `${formatMoney(payment.amount.toString(), payment.currency)} paid and held safely until the work is approved.`,
      },
    });
    return recordTalentNotice(tx, fundedNotice(payment.engagement, payment));
  }

  /**
   * Sandbox only: mark a sandbox payment as paid without a provider.
   */
  async simulateSandboxFunding(clientUserId: string, paymentId: string) {
    const payment = await db.engagementPayment.findUnique({
      where: { id: paymentId },
      include: { engagement: { select: paymentNoticeEngagementSelect } },
    });

    if (!payment) {
      throw new ServiceError('Payment record not found', 404);
    }
    if (payment.engagement.clientUserId !== clientUserId) {
      throw new ServiceError('Unauthorized', 403);
    }
    // Only payments the sandbox itself started; a real provider's pending
    // payment can never be marked paid this way.
    if (payment.provider !== 'SANDBOX' || !(await this.providers.get('SANDBOX'))) {
      throw new ServiceError('Sandbox payment simulation is disabled.', 403);
    }

    return runWithTalentNotices(async (tx, notify) => {
      const claimed = await tx.engagementPayment.updateMany({
        where: { id: paymentId, state: 'FUNDING_PENDING' },
        data: { state: 'FUNDED', fundedAt: new Date() },
      });
      if (claimed.count === 0) throw new ServiceError('Only pending funding can be simulated.', 409);

      await tx.paymentTransaction.updateMany({
        where: { engagementPaymentId: paymentId, type: 'FUNDING', status: 'PENDING' },
        data: { status: 'SUCCESS' },
      });

      await tx.engagementActivity.create({
        data: {
          engagementId: payment.engagementId,
          authorId: clientUserId,
          type: 'PAYMENT_FUNDED',
          description: `${formatMoney(payment.amount.toString(), payment.currency)} paid and held safely until the work is approved.`,
        },
      });
      await notify(fundedNotice(payment.engagement, payment));

      return tx.engagementPayment.findUniqueOrThrow({ where: { id: paymentId } });
    });
  }

  /**
   * Client releases held money to the professional after approving the work.
   */
  async releaseMilestonePayment(clientUserId: string, paymentId: string) {
    const payment = await this.loadHeldPayment(paymentId);

    if (payment.engagement.clientUserId !== clientUserId) {
      throw new ServiceError('Only the client can authorize payout release', 403);
    }
    if (payment.milestoneId && payment.milestone?.status !== 'APPROVED') {
      throw new ServiceError('Milestone payment can be released only after milestone approval.', 409);
    }
    return this.releaseHeldPayment(payment, clientUserId);
  }

  /**
   * Pays held money out to the professional's bank. Used by the client's
   * release and by an admin deciding a dispute for the professional.
   *
   * The payout and its reference are recorded before the provider is
   * called, so a transfer the provider accepted is never lost: its webhook
   * finds the record by reference even if our call timed out.
   */
  async releaseHeldPayment(payment: HeldPayment, actorId: string) {
    if (payment.state !== 'FUNDED') {
      throw new ServiceError(`Cannot release payment in state '${payment.state}'. Must be FUNDED.`, 400);
    }
    const account = payment.engagement.professionalProfile.paymentAccounts[0];
    if (!account) {
      throw new ServiceError('The professional must connect a verified payout account before release.', 409);
    }
    const provider = await this.providerFor(account.provider);
    const reference = newReference('payout');

    await db.$transaction(async (tx) => {
      const claimed = await tx.engagementPayment.updateMany({
        where: { id: payment.id, state: 'FUNDED' },
        data: { state: 'RELEASE_PENDING' },
      });
      if (claimed.count === 0) {
        throw new ServiceError('This payment is already being released or is no longer funded.', 409);
      }
      await tx.professionalPayout.create({
        data: {
          professionalProfileId: payment.engagement.professionalProfileId,
          engagementPaymentId: payment.id,
          amount: payment.netAmount,
          currency: payment.currency,
          status: 'PENDING',
          providerReference: reference,
        },
      });
      await tx.paymentTransaction.create({
        data: {
          engagementPaymentId: payment.id,
          type: 'RELEASE',
          amount: payment.netAmount,
          currency: payment.currency,
          status: 'PENDING',
          providerReference: reference,
        },
      });
    });

    let status: ProviderTransferStatus;
    try {
      ({ status } = await provider.releasePayout({
        reference,
        recipient: {
          accountCode: account.accountCode,
          bankCode: account.bankCode,
          accountNumber: account.accountNumberEncrypted ? decryptCredential(account.accountNumberEncrypted) : null,
          holderName: payment.engagement.professionalProfile.user.name || 'Professional Contractor',
        },
        amount: payment.netAmount.toNumber(),
        currency: payment.currency,
        reason: PAYOUT_NARRATION,
      }));
    } catch (error) {
      console.error('[payments] payout failed:', error instanceof Error ? error.message : error);
      if (error instanceof PaymentProviderError) {
        // The provider refused it outright: nothing left the balance.
        await db.$transaction((tx) => this.markTransferFailed(tx, payment.id, reference));
        throw new ServiceError("The payout couldn't be started, so the money is still held. Please try again.", 502);
      }
      // No answer (timeout or network): the transfer may still go through,
      // and its webhook will settle the record by reference.
      throw new ServiceError("The payout was sent, but its result isn't confirmed yet. It will update on its own.", 502);
    }

    if (status === 'FAILED') {
      await db.$transaction((tx) => this.markTransferFailed(tx, payment.id, reference));
      throw new ServiceError("The bank didn't accept the payout, so the money is still held. Please check the bank details and try again.", 502);
    }

    return runWithTalentNotices(async (tx, notify) => {
      if (status === 'SUCCESS') await this.markTransferSucceeded(tx, payment.id, reference);

      await tx.engagementActivity.create({
        data: {
          engagementId: payment.engagementId,
          authorId: actorId,
          type: 'PAYMENT_RELEASED',
          description: `${formatMoney(payment.netAmount.toString(), payment.currency)} released to the professional's bank.`,
        },
      });

      // Sent or still settling, it is on its way.
      await notify({
        type: 'talent_payment_released',
        recipientId: payment.engagement.professionalProfile.userId,
        actorId,
        subject: payment.engagement.title,
        link: routes.talentEngagement(payment.engagementId),
        detail: formatMoney(payment.netAmount.toString(), payment.currency),
      });

      return tx.engagementPayment.findUniqueOrThrow({ where: { id: payment.id } });
    });
  }

  /**
   * A transfer's final result from a webhook. Success completes the
   * release; failure puts the money back on hold so it can be released
   * again, and tells both sides.
   */
  private async applyTransferOutcome(
    tx: Prisma.TransactionClient,
    paymentId: string,
    reference: string,
    outcome: 'SUCCESS' | 'FAILED',
  ): Promise<Array<PendingTalentEmail | null>> {
    if (outcome === 'SUCCESS') {
      await this.markTransferSucceeded(tx, paymentId, reference);
      return [];
    }
    const changed = await this.markTransferFailed(tx, paymentId, reference);
    if (!changed) return [];

    const payment = await tx.engagementPayment.findUniqueOrThrow({
      where: { id: paymentId },
      include: { engagement: { select: paymentNoticeEngagementSelect } },
    });
    const detail = formatMoney(payment.netAmount.toString(), payment.currency);
    await tx.engagementActivity.create({
      data: {
        engagementId: payment.engagementId,
        authorId: payment.engagement.clientUserId,
        type: 'PAYMENT_RELEASE_FAILED',
        description: `The payout of ${detail} didn't reach the professional's bank. The money is held again.`,
      },
    });
    return Promise.all([
      recordTalentNotice(tx, {
        type: 'talent_payout_failed',
        recipientId: payment.engagement.professionalProfile.userId,
        actorId: null,
        subject: payment.engagement.title,
        link: routes.talentPayouts(),
        detail,
      }),
      recordTalentNotice(tx, {
        type: 'talent_payout_failed_client',
        recipientId: payment.engagement.clientUserId,
        actorId: null,
        subject: payment.engagement.title,
        link: routes.talentEngagement(payment.engagementId),
        detail,
      }),
    ]);
  }

  private async markTransferSucceeded(tx: Prisma.TransactionClient, paymentId: string, reference: string) {
    const now = new Date();
    const payout = await tx.professionalPayout.updateMany({
      where: { providerReference: reference, status: 'PENDING' },
      data: { status: 'SUCCESS', transferredAt: now },
    });
    if (payout.count === 0) return false;
    await tx.paymentTransaction.updateMany({
      where: { engagementPaymentId: paymentId, type: 'RELEASE', providerReference: reference, status: 'PENDING' },
      data: { status: 'SUCCESS' },
    });
    await tx.engagementPayment.updateMany({
      where: { id: paymentId, state: 'RELEASE_PENDING' },
      data: { state: 'RELEASED', releasedAt: now },
    });
    return true;
  }

  /** Puts the money back on hold. Returns false when this transfer was already settled. */
  private async markTransferFailed(tx: Prisma.TransactionClient, paymentId: string, reference: string) {
    const payout = await tx.professionalPayout.updateMany({
      where: { providerReference: reference, status: 'PENDING' },
      data: { status: 'FAILED' },
    });
    if (payout.count === 0) return false;
    await tx.paymentTransaction.updateMany({
      where: { engagementPaymentId: paymentId, type: 'RELEASE', providerReference: reference, status: 'PENDING' },
      data: { status: 'FAILED' },
    });
    await tx.engagementPayment.updateMany({
      where: { id: paymentId, state: 'RELEASE_PENDING' },
      data: { state: 'FUNDED', releasedAt: null },
    });
    return true;
  }

  /**
   * Returns held money to the client. The professional may always return
   * it; the client only before any work was submitted (otherwise they open
   * a dispute).
   */
  async requestOrProcessRefund(userId: string, input: RequestRefundInput) {
    const payment = await this.loadHeldPayment(input.paymentId);
    const isClient = payment.engagement.clientUserId === userId;
    const isProfessional = payment.engagement.professionalProfile.userId === userId;

    if (!isClient && !isProfessional) {
      throw new ServiceError('Unauthorized to request refund', 403);
    }
    if (isClient && !isProfessional && !clientMayRefundDirectly(payment)) {
      throw new ServiceError(
        payment.engagement.status === 'DISPUTED'
          ? 'This contract is in dispute, so the money stays held until the dispute is decided.'
          : 'Work has been handed in for this payment, so it can no longer be refunded directly. Open a dispute and it will be reviewed.',
        409,
      );
    }
    return this.refundHeldPayment(payment, userId, input.reason);
  }

  /**
   * Refunds held money through the provider that took it. Used by the
   * parties and by an admin deciding a dispute for the client.
   */
  async refundHeldPayment(payment: HeldPayment, actorId: string, reason: string) {
    if (payment.state !== 'FUNDED' || !payment.providerReference) {
      throw new ServiceError('Only a funded, unreleased payment can be refunded.', 409);
    }
    const provider = await this.providerFor(payment.provider);

    const claimed = await db.engagementPayment.updateMany({
      where: { id: payment.id, state: 'FUNDED' },
      data: { state: 'REFUND_PENDING' },
    });
    if (claimed.count === 0) throw new ServiceError('This payment is already being processed.', 409);

    let providerRefund;
    try {
      providerRefund = await provider.processRefund({
        providerReference: payment.providerReference,
        amount: payment.amount.toNumber(),
      });
    } catch (error) {
      console.error('[payments] refund failed:', error instanceof Error ? error.message : error);
      if (error instanceof PaymentProviderError) {
        // Refused outright: nothing moved, so the money is held again.
        await db.engagementPayment.updateMany({ where: { id: payment.id, state: 'REFUND_PENDING' }, data: { state: 'FUNDED' } });
        throw new ServiceError("The refund couldn't be started, so the money is still held. Please try again.", 502);
      }
      throw new ServiceError('Refund status is pending provider reconciliation.', 502);
    }

    const recipients = new Set([payment.engagement.clientUserId, payment.engagement.professionalProfile.userId]);
    recipients.delete(actorId);

    return runWithTalentNotices(async (tx, notify) => {
      const refund = await tx.refund.create({
        data: {
          engagementPaymentId: payment.id,
          requestedById: actorId,
          amount: payment.amount,
          reason,
          status: providerRefund.status,
          processedAt: providerRefund.status === 'APPROVED' ? new Date() : null,
        },
      });

      await tx.engagementPayment.update({
        where: { id: payment.id },
        data: {
          state: providerRefund.status === 'APPROVED'
            ? 'REFUNDED'
            : providerRefund.status === 'REJECTED'
              ? 'FUNDED'
              : 'REFUND_PENDING',
          refundedAt: providerRefund.status === 'APPROVED' ? new Date() : null,
        },
      });

      await tx.paymentTransaction.create({
        data: {
          engagementPaymentId: payment.id,
          type: 'REFUND',
          amount: payment.amount,
          currency: payment.currency,
          status: providerRefund.status === 'APPROVED' ? 'SUCCESS' : providerRefund.status === 'REJECTED' ? 'FAILED' : 'PENDING',
          providerReference: providerRefund.refundReference,
        },
      });

      await tx.engagementActivity.create({
        data: {
          engagementId: payment.engagementId,
          authorId: actorId,
          type: 'REFUND_PROCESSED',
          description: `Refund of ${formatMoney(payment.amount.toString(), payment.currency)} to the client: ${reason}`,
        },
      });

      if (providerRefund.status !== 'REJECTED') {
        for (const recipientId of recipients) {
          await notify({
            type: 'talent_payment_refunded',
            recipientId,
            actorId,
            subject: payment.engagement.title,
            link: routes.talentEngagement(payment.engagementId),
            detail: formatMoney(payment.amount.toString(), payment.currency),
          });
        }
      }

      return refund;
    });
  }

  /** A payment with everything release and refund need, or 404. */
  async loadHeldPayment(paymentId: string): Promise<HeldPayment> {
    const payment = await db.engagementPayment.findUnique({
      where: { id: paymentId },
      include: heldPaymentInclude,
    });
    if (!payment) throw new ServiceError('Payment record not found', 404);
    return payment;
  }

  /** Every held payment on a contract, for deciding a dispute. */
  async listFundedPayments(engagementId: string): Promise<HeldPayment[]> {
    return db.engagementPayment.findMany({
      where: { engagementId, state: 'FUNDED' },
      include: heldPaymentInclude,
      orderBy: { createdAt: 'asc' },
    });
  }

  /**
   * Payments and an overview for the contract page, with what this viewer
   * may do with each one.
   */
  async getEngagementPayments(userId: string, engagementId: string) {
    const engagement = await db.engagement.findUnique({
      where: { id: engagementId },
      select: {
        id: true,
        status: true,
        clientUserId: true,
        professionalProfile: { select: { userId: true } },
      },
    });

    if (!engagement) {
      throw new ServiceError('Engagement not found', 404);
    }

    const isClient = engagement.clientUserId === userId;
    const isProfessional = engagement.professionalProfile.userId === userId;
    if (!isClient && !isProfessional) {
      throw new ServiceError('Unauthorized access to engagement payments', 403);
    }

    const payments = await db.engagementPayment.findMany({
      where: { engagementId },
      include: {
        milestone: true,
        transactions: true,
        payouts: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    let totalHeld = 0;
    let totalReleased = 0;
    let totalNetPayout = 0;

    const withActions = payments.map((payment) => {
      if ((HELD_PAYMENT_STATES as readonly string[]).includes(payment.state)) totalHeld += Number(payment.amount);
      if (payment.state === 'RELEASED') {
        totalReleased += Number(payment.amount);
        totalNetPayout += Number(payment.netAmount);
      }
      const funded = payment.state === 'FUNDED';
      return {
        ...payment,
        canRefund: funded && (isProfessional || clientMayRefundDirectly({ milestone: payment.milestone, engagement })),
      };
    });

    return {
      payments: withActions,
      summary: {
        totalHeld,
        // Kept for older clients: money paid in and not refunded.
        totalFunded: totalHeld + totalReleased,
        totalReleased,
        totalNetPayout,
        currency: payments[0]?.currency || DEFAULT_PAYMENT_CURRENCY,
        platformFeeRate: await getPlatformFeePercentage(),
        sandboxEnabled: (await this.providers.active())?.id === 'SANDBOX',
      },
    };
  }
}

/** Payout account fields safe to send to the browser (never the stored number). */
const payoutAccountPublicSelect = {
  id: true,
  professionalProfileId: true,
  provider: true,
  accountNumberMasked: true,
  bankName: true,
  bankCode: true,
  currency: true,
  isVerified: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.ProfessionalPaymentAccountSelect;

/** Tell the professional their payment is now held for them. */
function fundedNotice(
  engagement: PaymentNoticeEngagement,
  payment: { netAmount: Prisma.Decimal; currency: string },
): TalentNotice {
  return {
    type: 'talent_payment_funded',
    recipientId: engagement.professionalProfile.userId,
    actorId: engagement.clientUserId,
    subject: engagement.title,
    link: routes.talentEngagement(engagement.id),
    detail: formatMoney(payment.netAmount.toString(), payment.currency),
  };
}

export const paymentService = new PaymentService();
