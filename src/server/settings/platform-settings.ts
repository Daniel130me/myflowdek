import { z } from 'zod';
import { db } from '@/server/db/client';
import { ServiceError } from '@/server/http/errors';
import { decryptCredential, encryptCredential } from '@/server/storage/crypto';

/**
 * Platform settings a super admin changes from the admin page: payments
 * (fee, provider, provider keys) and sign-in (Google client).
 *
 * Each setting resolves in this order:
 *   1. the value saved on the admin page (a PlatformSetting row),
 *   2. the server's environment variable (Northflank settings),
 *   3. the built-in default, if it has one.
 *
 * Secret settings (payment keys) are stored encrypted with the app's
 * credential key, are never returned to the browser, and show only their
 * last few characters so an admin can tell which key is in use.
 *
 * Reads are cached briefly per server instance; a save clears this
 * instance's cache at once, and other instances pick it up within
 * SETTINGS_CACHE_TTL_MS.
 */

/** Highest platform fee the admin page accepts, as a guard against typos (e.g. 20 for 2). */
export const MAX_PLATFORM_FEE_PERCENT = 30;
export const DEFAULT_PLATFORM_FEE_PERCENT = 2;

/** Payment providers an admin can choose for new payments. */
export const SELECTABLE_PAYMENT_PROVIDERS = ['FLUTTERWAVE', 'PAYSTACK'] as const;

/** Short enough that a change reaches every server quickly, long enough to spare the database. */
export const SETTINGS_CACHE_TTL_MS = 30_000;

/** Characters of a secret shown back to the admin. */
const SECRET_HINT_LENGTH = 4;

/** A webhook hash is a shared password with the provider; shorter ones are guessable. */
const MIN_WEBHOOK_HASH_LENGTH = 16;

/** Google client secrets are long random strings; anything this short is a paste mistake. */
const MIN_OAUTH_SECRET_LENGTH = 20;

/** Sections of the admin page a setting appears in. */
export type SettingGroup = 'payments' | 'signIn';
/** Which kind of field the admin page shows for a setting. */
export type SettingInput = 'number' | 'text' | 'secret' | 'provider';

interface SettingDefinition<T> {
  label: string;
  group: SettingGroup;
  input: SettingInput;
  /** Environment variable used when nothing is saved on the admin page. */
  envVar: string;
  secret: boolean;
  /** Validates and normalizes what an admin types. */
  schema: z.ZodType<T>;
  /** Turns a stored or environment string into the value. */
  parse: (raw: string) => T | null;
  defaultValue: T | null;
}

const parseNumber = (raw: string) => {
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
};
const parseText = (raw: string) => (raw.trim() ? raw.trim() : null);

export const PLATFORM_SETTINGS = {
  platformFeePercent: {
    label: 'Platform fee (%)',
    group: 'payments',
    input: 'number',
    envVar: 'PLATFORM_FEE_PERCENTAGE',
    secret: false,
    schema: z.coerce.number().min(0, 'The fee cannot be negative.').max(MAX_PLATFORM_FEE_PERCENT, `The fee can be at most ${MAX_PLATFORM_FEE_PERCENT}%.`),
    parse: (raw) => {
      const value = parseNumber(raw);
      return value != null && value >= 0 && value <= MAX_PLATFORM_FEE_PERCENT ? value : null;
    },
    defaultValue: DEFAULT_PLATFORM_FEE_PERCENT,
  } satisfies SettingDefinition<number>,
  paymentProvider: {
    label: 'Payment provider',
    group: 'payments',
    input: 'provider',
    envVar: 'PAYMENT_PROVIDER',
    secret: false,
    schema: z.enum(SELECTABLE_PAYMENT_PROVIDERS),
    parse: (raw) => {
      const value = raw.trim().toUpperCase();
      return (SELECTABLE_PAYMENT_PROVIDERS as readonly string[]).includes(value)
        ? (value as (typeof SELECTABLE_PAYMENT_PROVIDERS)[number])
        : null;
    },
    defaultValue: null,
  } satisfies SettingDefinition<(typeof SELECTABLE_PAYMENT_PROVIDERS)[number]>,
  flutterwaveSecretKey: {
    label: 'Flutterwave secret key',
    group: 'payments',
    input: 'secret',
    envVar: 'FLUTTERWAVE_SECRET_KEY',
    secret: true,
    // Its secret keys start like this; a public key (FLWPUBK) is a common paste mistake.
    schema: z.string().trim().regex(/^FLWSECK(_TEST)?-\S{8,}$/, 'Paste the secret key (it starts with FLWSECK).'),
    parse: parseText,
    defaultValue: null,
  } satisfies SettingDefinition<string>,
  flutterwaveWebhookHash: {
    label: 'Flutterwave webhook secret hash',
    group: 'payments',
    input: 'secret',
    envVar: 'FLUTTERWAVE_WEBHOOK_HASH',
    secret: true,
    schema: z.string().trim().min(MIN_WEBHOOK_HASH_LENGTH, `Use at least ${MIN_WEBHOOK_HASH_LENGTH} characters.`).max(200),
    parse: parseText,
    defaultValue: null,
  } satisfies SettingDefinition<string>,
  paystackSecretKey: {
    label: 'Paystack secret key',
    group: 'payments',
    input: 'secret',
    envVar: 'PAYSTACK_SECRET_KEY',
    secret: true,
    // Paystack secret keys start sk_test_ or sk_live_; public keys start pk_.
    schema: z.string().trim().regex(/^sk_(test|live)_\S{8,}$/, 'Paste the secret key (it starts with sk_test_ or sk_live_).'),
    parse: parseText,
    defaultValue: null,
  } satisfies SettingDefinition<string>,
  googleClientId: {
    label: 'Google client ID',
    group: 'signIn',
    input: 'text',
    envVar: 'GOOGLE_CLIENT_ID',
    secret: false,
    // The shape Google Cloud Console gives OAuth client IDs.
    schema: z.string().trim().regex(/^[0-9]+-[a-z0-9]+\.apps\.googleusercontent\.com$/, 'Paste the client ID (it ends with .apps.googleusercontent.com).'),
    parse: parseText,
    defaultValue: null,
  } satisfies SettingDefinition<string>,
  googleClientSecret: {
    label: 'Google client secret',
    group: 'signIn',
    input: 'secret',
    envVar: 'GOOGLE_CLIENT_SECRET',
    secret: true,
    schema: z.string().trim().min(MIN_OAUTH_SECRET_LENGTH, 'Paste the client secret from Google Cloud Console.').max(200),
    parse: parseText,
    defaultValue: null,
  } satisfies SettingDefinition<string>,
} as const;

export type PlatformSettingKey = keyof typeof PLATFORM_SETTINGS;
export const PLATFORM_SETTING_KEYS = Object.keys(PLATFORM_SETTINGS) as PlatformSettingKey[];

type SettingValue<K extends PlatformSettingKey> = NonNullable<ReturnType<(typeof PLATFORM_SETTINGS)[K]['parse']>>;
export type ResolvedPlatformSettings = { [K in PlatformSettingKey]: SettingValue<K> | null };

/** Where a setting's current value comes from, as the admin page shows it. */
export type SettingSource = 'admin' | 'server' | 'default' | 'unset';

export interface PlatformSettingView {
  key: PlatformSettingKey;
  label: string;
  group: SettingGroup;
  input: SettingInput;
  secret: boolean;
  source: SettingSource;
  /** The value for ordinary settings; for secrets, null. */
  value: string | number | null;
  /** For secrets: "…1a2b", the last characters of the key in use. */
  hint: string | null;
  /** True when a saved secret can no longer be decrypted (the server key changed). */
  unreadable: boolean;
  updatedAt: string | null;
  updatedBy: string | null;
}

/** Change set from the admin page: a value to save, or null to go back to the server's value. */
export const updatePlatformSettingsSchema = z
  .object(
    Object.fromEntries(
      PLATFORM_SETTING_KEYS.map((key) => [key, PLATFORM_SETTINGS[key].schema.nullable().optional()]),
    ) as { [K in PlatformSettingKey]: z.ZodOptional<z.ZodNullable<(typeof PLATFORM_SETTINGS)[K]['schema']>> },
  )
  .strict()
  .refine((patch) => Object.values(patch).some((value) => value !== undefined), 'Nothing to save.');

export type UpdatePlatformSettingsInput = z.infer<typeof updatePlatformSettingsSchema>;

interface StoredRow {
  key: string;
  value: string;
  isSecret: boolean;
  updatedAt: Date;
  updatedBy: { name: string | null; email: string } | null;
}

export class PlatformSettingsService {
  private cache: { rows: StoredRow[]; expiresAt: number } | null = null;

  constructor(
    private env: () => NodeJS.ProcessEnv = () => process.env,
    private now: () => number = Date.now,
  ) {}

  /** Every saved row, from the cache when fresh (one query per TTL). */
  private async rows(): Promise<StoredRow[]> {
    if (this.cache && this.cache.expiresAt > this.now()) return this.cache.rows;
    const rows = await db.platformSetting.findMany({
      select: { key: true, value: true, isSecret: true, updatedAt: true, updatedBy: { select: { name: true, email: true } } },
    });
    this.cache = { rows, expiresAt: this.now() + SETTINGS_CACHE_TTL_MS };
    return rows;
  }

  private resolveOne(key: PlatformSettingKey, rows: StoredRow[]) {
    const definition = PLATFORM_SETTINGS[key];
    const row = rows.find((candidate) => candidate.key === key);
    if (row) {
      try {
        const raw = row.isSecret ? decryptCredential(row.value) : row.value;
        const value = definition.parse(raw);
        if (value != null) return { value, source: 'admin' as const, row, unreadable: false };
      } catch {
        // The credential key changed since this was saved. Fall back to the
        // server's value rather than failing payments, and say so on the page.
        console.error(`[settings] could not read saved ${key}; using the server value`);
        return { ...this.fallback(key), row, unreadable: true };
      }
    }
    return { ...this.fallback(key), row: null, unreadable: false };
  }

  private fallback(key: PlatformSettingKey) {
    const definition = PLATFORM_SETTINGS[key];
    const fromEnv = this.env()[definition.envVar];
    const envValue = fromEnv && !fromEnv.includes('placeholder') ? definition.parse(fromEnv) : null;
    if (envValue != null) return { value: envValue, source: 'server' as const };
    if (definition.defaultValue != null) return { value: definition.defaultValue, source: 'default' as const };
    return { value: null, source: 'unset' as const };
  }

  /** Current values for the server's own use (secrets in clear). */
  async resolve(): Promise<ResolvedPlatformSettings> {
    const rows = await this.rows();
    return Object.fromEntries(PLATFORM_SETTING_KEYS.map((key) => [key, this.resolveOne(key, rows).value])) as ResolvedPlatformSettings;
  }

  /** What the admin page shows: sources and hints, never a secret in full. */
  async view(): Promise<PlatformSettingView[]> {
    const rows = await this.rows();
    return PLATFORM_SETTING_KEYS.map((key) => {
      const definition = PLATFORM_SETTINGS[key];
      const { value, source, row, unreadable } = this.resolveOne(key, rows);
      return {
        key,
        label: definition.label,
        group: definition.group,
        input: definition.input,
        secret: definition.secret,
        source,
        value: definition.secret ? null : (value as string | number | null),
        hint: definition.secret && typeof value === 'string' ? `…${value.slice(-SECRET_HINT_LENGTH)}` : null,
        unreadable,
        updatedAt: row?.updatedAt.toISOString() ?? null,
        updatedBy: row?.updatedBy ? row.updatedBy.name ?? row.updatedBy.email : null,
      };
    });
  }

  /**
   * Save or clear settings from the admin page, all or nothing, with one
   * audit entry per changed setting (never containing a secret).
   */
  async update(adminUserId: string, patch: UpdatePlatformSettingsInput) {
    const changes = PLATFORM_SETTING_KEYS.filter((key) => patch[key] !== undefined);
    if (changes.length === 0) throw new ServiceError('Nothing to save.', 400);

    await db.$transaction(async (tx) => {
      for (const key of changes) {
        const definition = PLATFORM_SETTINGS[key];
        const next = patch[key];
        if (next === null) {
          await tx.platformSetting.deleteMany({ where: { key } });
        } else {
          const raw = String(next);
          const value = definition.secret ? encryptCredential(raw) : raw;
          await tx.platformSetting.upsert({
            where: { key },
            create: { key, value, isSecret: definition.secret, updatedById: adminUserId },
            update: { value, isSecret: definition.secret, updatedById: adminUserId },
          });
        }
        await tx.auditLog.create({
          data: {
            userId: adminUserId,
            action: 'platform_setting_changed',
            meta: {
              key,
              change: next === null ? 'reverted_to_server_value' : 'saved',
              // Ordinary values are worth keeping in the log; secrets never are.
              ...(definition.secret || next === null ? {} : { value: next }),
            },
          },
        });
      }
    });

    this.cache = null;
    return this.view();
  }

  /** Forget cached values (tests, or after an out-of-band change). */
  clearCache() {
    this.cache = null;
  }
}

export const platformSettings = new PlatformSettingsService();
