import { FlutterwavePaymentProvider } from './flutterwave.provider';
import { isPaymentProviderId, type MarketplacePaymentProvider } from './payment.provider';
import { PaystackPaymentProvider } from './paystack.provider';
import { SandboxPaymentProvider } from './sandbox.provider';

/**
 * Which payment provider handles what.
 *
 * - New checkouts and new payout accounts use the *active* provider:
 *   PAYMENT_PROVIDER (PAYSTACK or FLUTTERWAVE) when that one has its keys,
 *   otherwise the first real provider below that has keys, otherwise the
 *   local sandbox when it is switched on (never in production).
 * - Everything already stored (a payment, a payout account, a webhook)
 *   goes to the provider recorded on it, through `get`, so switching the
 *   active provider never strands an existing payment.
 */
export interface PaymentProviderSet {
  active(): MarketplacePaymentProvider | null;
  get(id: string): MarketplacePaymentProvider | null;
}

/** Real providers in fallback order when PAYMENT_PROVIDER is unset or has no keys. */
export function createPaymentProviderSet(
  realProviders: MarketplacePaymentProvider[] = [new PaystackPaymentProvider(), new FlutterwavePaymentProvider()],
  sandbox: MarketplacePaymentProvider = new SandboxPaymentProvider(),
  preferred: () => string | undefined = () => process.env.PAYMENT_PROVIDER,
): PaymentProviderSet {
  const all = [...realProviders, sandbox];
  return {
    active() {
      const wanted = preferred()?.trim().toUpperCase();
      if (wanted && isPaymentProviderId(wanted)) {
        const chosen = realProviders.find((provider) => provider.id === wanted);
        if (chosen?.isConfigured()) return chosen;
      }
      return realProviders.find((provider) => provider.isConfigured())
        ?? (sandbox.isConfigured() ? sandbox : null);
    },
    get(id) {
      const provider = all.find((candidate) => candidate.id === id);
      return provider?.isConfigured() ? provider : null;
    },
  };
}

/** A set holding one provider, for tests and scripts. */
export function singleProviderSet(provider: MarketplacePaymentProvider): PaymentProviderSet {
  return {
    active: () => provider,
    get: (id) => (id === provider.id ? provider : null),
  };
}

export const defaultPaymentProviders = createPaymentProviderSet();
