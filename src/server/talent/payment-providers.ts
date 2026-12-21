import { platformSettings, type PlatformSettingsService } from '@/server/settings/platform-settings';
import { FlutterwavePaymentProvider } from './flutterwave.provider';
import { isPaymentProviderId, type MarketplacePaymentProvider } from './payment.provider';
import { PaystackPaymentProvider } from './paystack.provider';
import { SandboxPaymentProvider } from './sandbox.provider';

/**
 * Which payment provider handles what.
 *
 * - New checkouts and new payout accounts use the *active* provider: the
 *   one chosen on the admin page (or PAYMENT_PROVIDER) when it has its keys,
 *   otherwise the first real provider in REAL_PROVIDER_ORDER that has keys,
 *   otherwise the local sandbox when it is switched on (never in production).
 * - Everything already stored (a payment, a payout account, a webhook)
 *   goes to the provider recorded on it, through `get`, so switching the
 *   active provider never strands an existing payment.
 *
 * Keys and the choice come from platform settings (admin page first, then
 * the server's environment), read on each call through the settings cache.
 */
export interface PaymentProviderSet {
  active(): Promise<MarketplacePaymentProvider | null>;
  get(id: string): Promise<MarketplacePaymentProvider | null>;
}

/** Everything the providers need from settings. */
export interface PaymentConfig {
  preferredProvider: string | null;
  paystack: { secretKey: string | null; webhookSecret: string | null };
  flutterwave: { secretKey: string | null; webhookHash: string | null };
}

/** Fallback order when no provider is chosen, or the chosen one has no keys. */
const REAL_PROVIDER_ORDER = ['FLUTTERWAVE', 'PAYSTACK'] as const;

export async function loadPaymentConfig(
  settings: PlatformSettingsService = platformSettings,
  env: NodeJS.ProcessEnv = process.env,
): Promise<PaymentConfig> {
  const resolved = await settings.resolve();
  return {
    preferredProvider: resolved.paymentProvider,
    // An older-style separate Paystack webhook secret is only read from the
    // server; Paystack itself signs with the secret key.
    paystack: { secretKey: resolved.paystackSecretKey, webhookSecret: env.PAYSTACK_WEBHOOK_SECRET || null },
    flutterwave: { secretKey: resolved.flutterwaveSecretKey, webhookHash: resolved.flutterwaveWebhookHash },
  };
}

function realProviders(config: PaymentConfig): MarketplacePaymentProvider[] {
  const built = {
    FLUTTERWAVE: new FlutterwavePaymentProvider(config.flutterwave),
    PAYSTACK: new PaystackPaymentProvider(config.paystack),
  };
  return REAL_PROVIDER_ORDER.map((id) => built[id]);
}

export function createPaymentProviderSet(
  loadConfig: () => Promise<PaymentConfig> = () => loadPaymentConfig(),
  sandbox: MarketplacePaymentProvider = new SandboxPaymentProvider(),
): PaymentProviderSet {
  return {
    async active() {
      const config = await loadConfig();
      const real = realProviders(config);
      const wanted = config.preferredProvider?.trim().toUpperCase();
      if (wanted && isPaymentProviderId(wanted)) {
        const chosen = real.find((provider) => provider.id === wanted);
        if (chosen?.isConfigured()) return chosen;
      }
      return real.find((provider) => provider.isConfigured()) ?? (sandbox.isConfigured() ? sandbox : null);
    },
    async get(id) {
      const provider = [...realProviders(await loadConfig()), sandbox].find((candidate) => candidate.id === id);
      return provider?.isConfigured() ? provider : null;
    },
  };
}

/** A set holding one provider, for tests and scripts. */
export function singleProviderSet(provider: MarketplacePaymentProvider): PaymentProviderSet {
  return {
    active: async () => provider,
    get: async (id) => (id === provider.id ? provider : null),
  };
}

export const defaultPaymentProviders = createPaymentProviderSet();
