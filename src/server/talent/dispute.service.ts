import { db } from '@/server/db/client';
import { ServiceError } from '@/server/http/errors';
import { routes } from '@/shared/navigation/routes';
import { formatMoney } from '@/shared/utils/format';
import { paymentService, type PaymentService } from './payment.service';
import type { ResolveDisputeInput } from './payment.schemas';
import { runWithTalentNotices } from './talent-notifications';

/**
 * Platform admins decide disputes over money held in escrow. Each outcome
 * moves every held payment on the contract the same way:
 *
 *   PAY_PROFESSIONAL -> release it all to the professional; contract completed
 *   REFUND_CLIENT    -> refund it all to the client; contract cancelled
 *   RESUME           -> nothing moves; the contract goes back to active
 *
 * Payments are moved one by one through the payment service. If one fails,
 * the contract stays in dispute and the admin can run the same decision
 * again: payments already moved are no longer held, so only the rest move.
 */

/** What each outcome says to both parties, in the dispute notice. */
const OUTCOME_SUMMARY: Record<ResolveDisputeInput['outcome'], string> = {
  PAY_PROFESSIONAL: 'the held money goes to the freelancer',
  REFUND_CLIENT: 'the held money goes back to the client',
  RESUME: 'the contract continues and the money stays held',
};

const OUTCOME_STATUS: Record<ResolveDisputeInput['outcome'], 'COMPLETED' | 'CANCELLED' | 'ACTIVE'> = {
  PAY_PROFESSIONAL: 'COMPLETED',
  REFUND_CLIENT: 'CANCELLED',
  RESUME: 'ACTIVE',
};

export class DisputeService {
  constructor(private payments: PaymentService = paymentService) {}

  /** Open disputes with what is held on each, oldest first. */
  async listOpenDisputes() {
    const engagements = await db.engagement.findMany({
      where: { status: 'DISPUTED' },
      orderBy: { disputedAt: 'asc' },
      select: {
        id: true,
        title: true,
        currency: true,
        disputedAt: true,
        disputeReason: true,
        clientUser: { select: { name: true, email: true } },
        professionalProfile: { select: { user: { select: { name: true, email: true } } } },
        payments: { where: { state: 'FUNDED' }, select: { amount: true } },
      },
    });
    return engagements.map(({ payments, professionalProfile, clientUser, ...engagement }) => ({
      ...engagement,
      client: clientUser,
      professional: professionalProfile.user,
      heldAmount: payments.reduce((sum, payment) => sum + Number(payment.amount), 0),
      link: routes.talentEngagement(engagement.id),
    }));
  }

  async resolveDispute(adminUserId: string, engagementId: string, input: ResolveDisputeInput) {
    const engagement = await db.engagement.findUnique({
      where: { id: engagementId },
      select: { id: true, title: true, status: true, clientUserId: true, professionalProfile: { select: { userId: true } } },
    });
    if (!engagement) throw new ServiceError('Engagement not found.', 404);
    if (engagement.status !== 'DISPUTED') throw new ServiceError('This contract is not in dispute.', 409);

    const held = await this.payments.listFundedPayments(engagementId);
    const failures: string[] = [];
    for (const payment of held) {
      try {
        if (input.outcome === 'PAY_PROFESSIONAL') {
          await this.payments.releaseHeldPayment(payment, adminUserId);
        } else if (input.outcome === 'REFUND_CLIENT') {
          await this.payments.refundHeldPayment(payment, adminUserId, `Dispute decided: ${input.note}`);
        }
      } catch (error) {
        failures.push(`${formatMoney(payment.amount.toString(), payment.currency)}: ${error instanceof Error ? error.message : 'failed'}`);
      }
    }
    if (failures.length > 0) {
      throw new ServiceError(
        `Some held payments could not be moved, so the contract is still in dispute. Try the same decision again. ${failures.join(' ')}`,
        502,
      );
    }

    const now = new Date();
    const status = OUTCOME_STATUS[input.outcome];
    return runWithTalentNotices(async (tx, notify) => {
      // Guarded on DISPUTED so two admins deciding at once can't both apply.
      const updated = await tx.engagement.updateMany({
        where: { id: engagementId, status: 'DISPUTED' },
        data: {
          status,
          ...(status === 'COMPLETED' ? { completedAt: now } : {}),
          ...(status === 'CANCELLED' ? { cancelledAt: now, cancellationReason: `Dispute decided: ${input.note}` } : {}),
        },
      });
      if (updated.count === 0) throw new ServiceError('This dispute was already decided.', 409);

      await tx.engagementActivity.create({
        data: {
          engagementId,
          authorId: adminUserId,
          type: 'DISPUTE_RESOLVED',
          description: `Dispute decided by Swifter Manager: ${OUTCOME_SUMMARY[input.outcome]}. ${input.note}`,
          metadata: { outcome: input.outcome },
        },
      });
      await tx.auditLog.create({
        data: {
          userId: adminUserId,
          action: 'talent_dispute_resolved',
          meta: { engagementId, outcome: input.outcome, heldPayments: held.length },
        },
      });

      for (const recipientId of [engagement.clientUserId, engagement.professionalProfile.userId]) {
        await notify({
          type: 'talent_dispute_resolved',
          recipientId,
          actorId: null,
          subject: engagement.title,
          link: routes.talentEngagement(engagementId),
          detail: OUTCOME_SUMMARY[input.outcome],
        });
      }
      return { engagementId, status, movedPayments: held.length };
    });
  }
}

export const disputeService = new DisputeService();
