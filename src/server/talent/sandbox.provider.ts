import crypto from 'crypto';
import {
  isPaymentSandboxEnabled,
  maskAccountNumber,
  type InitializeCheckoutInput,
  type MarketplacePaymentProvider,
  type PayoutBank,
  type RegisterPayoutAccountInput,
} from './payment.provider';
import { routes } from '@/shared/navigation/routes';

/**
 * Banks offered by the local sandbox. Clearly fake so a sandbox account can
 * never be mistaken for a real one.
 */
export const SANDBOX_PAYOUT_BANKS: readonly PayoutBank[] = [
  { code: '001', name: 'Sandbox Test Bank' },
  { code: '002', name: 'Sandbox Second Bank' },
];

/**
 * A local stand-in for development and automated tests: no network, no
 * money. It is only available outside production with
 * PAYMENTS_SANDBOX_ENABLED=true (see isPaymentSandboxEnabled), and funding is
 * confirmed through the "simulate funding" action, never by webhook.
 */
export class SandboxPaymentProvider implements MarketplacePaymentProvider {
  readonly id = 'SANDBOX' as const;

  isConfigured() {
    return isPaymentSandboxEnabled();
  }

  async listPayoutBanks(): Promise<PayoutBank[]> {
    return [...SANDBOX_PAYOUT_BANKS];
  }

  async registerPayoutAccount(input: RegisterPayoutAccountInput) {
    return {
      accountCode: `sandbox-${crypto.randomBytes(8).toString('hex')}`,
      accountNumberMasked: maskAccountNumber(input.accountNumber),
      accountName: null,
      needsAccountNumberForPayout: false,
    };
  }

  async initializeCheckout(input: InitializeCheckoutInput) {
    // Back to the contract, where the sandbox offers "simulate funding".
    return { checkoutUrl: `${routes.talentEngagement(input.engagementId)}?payment_ref=${encodeURIComponent(input.reference)}` };
  }

  async parseWebhook() {
    return null;
  }

  async releasePayout() {
    return { status: 'SUCCESS' as const };
  }

  async processRefund(input: { providerReference: string }) {
    return { refundReference: `sandbox-refund-${input.providerReference}`, status: 'APPROVED' as const };
  }
}
