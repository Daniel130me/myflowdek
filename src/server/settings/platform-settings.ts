import { z } from 'zod';
import { db } from '@/server/db/client';
import { ServiceError } from '@/server/http/errors';
import { decryptCredential, encryptCredential } from '@/server/storage/crypto';

/**
 * Platform settings a super admin changes from the admin page: payments
 * (fee, provider, provider keys), sign-in (Google client) and support (the
 * address people can write to).
 *
 * Each setting resolves in this order:
 *   1. the value saved on the admin page (a PlatformSetting row),
 *   2. the server's environment variables (Northflank settings), in the
 *      order the definition lists them,
 *   3. the built-in default, if it has one.
 *
 * Some settings only work as a pair, like an OAuth client ID and its
 * secret (SETTING_PAIRS). A pair always comes from one place: both saved
 * on the admin page, or both from the same pair of server variables. A
 * half-saved pair is never mixed with a server value, because an ID from
 * one Google client with the secret of another fails at sign-in.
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
export type SettingGroup = 'payments' | 'signIn' | 'support';
/** Which kind of field the admin page shows for a setting. */
export type SettingInput = 'number' | 'text' | 'secret' | 'provider';

interface SettingDefinition<T> {
  label: string;
  group: SettingGroup;
  input: SettingInput;
  /**
   * Environment variables used when nothing is saved on the admin page, in
   * order; the first one holding a usable value wins.
   */
  envVars: readonly string[];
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
    envVars: ['PLATFORM_FEE_PERCENTAGE'],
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
    envVars: ['PAYMENT_PROVIDER'],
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
    envVars: ['FLUTTERWAVE_SECRET_KEY'],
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
    envVars: ['FLUTTERWAVE_WEBHOOK_HASH'],
    secret: true,
    schema: z.string().trim().min(MIN_WEBHOOK_HASH_LENGTH, `Use at least ${MIN_WEBHOOK_HASH_LENGTH} characters.`).max(200),
    parse: parseText,
    defaultValue: null,
  } satisfies SettingDefinition<string>,
  paystackSecretKey: {
    label: 'Paystack secret key',
    group: 'payments',
    input: 'secret',
    envVars: ['PAYSTACK_SECRET_KEY'],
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
    // A sign-in-only client first; otherwise the Google Drive client, which
    // works for sign-in once its redirect URI includes /api/auth/callback/google.
    envVars: ['GOOGLE_CLIENT_ID', 'GOOGLE_DRIVE_CLIENT_ID'],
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
    envVars: ['GOOGLE_CLIENT_SECRET', 'GOOGLE_DRIVE_CLIENT_SECRET'],
    secret: true,
    schema: z.string().trim().min(MIN_OAUTH_SECRET_LENGTH, 'Paste the client secret from Google Cloud Console.').max(200),
    parse: parseText,
    defaultValue: null,
  } satisfies SettingDefinition<string>,
  supportEmail: {
    label: 'Support email address',
    group: 'support',
    input: 'text',
    envVars: ['SUPPORT_EMAIL'],
    secret: false,
    schema: z.string().trim().toLowerCase().email('Enter an email address, e.g. support@swiftermanager.com.').max(254),
    parse: (raw) => {
      const value = raw.trim().toLowerCase();
      return z.string().email().safeParse(value).success ? value : null;
    },
    defaultValue: null,
  } satisfies SettingDefinition<string>,
} as const;

export type PlatformSettingKey = keyof typeof PLATFORM_SETTINGS;
export const PLATFORM_SETTING_KEYS = Object.keys(PLATFORM_SETTINGS) as PlatformSettingKey[];

/**
 * Settings that only work together. Both members list their server
 * variables in matching order, so the Nth variable of one pairs with the
 * Nth of the other.
 */
export const SETTING_PAIRS: ReadonlyArray<readonly [PlatformSettingKey, PlatformSettingKey]> = [
  ['googleClientId', 'googleClientSecret'],
];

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
  /** When the source is the server: the environment variable in use. */
  serverVariable: string | null;
  /** For a paired setting: the other half, which must come from the same place. */
  pairedWith: PlatformSettingKey | null;
  /**
   * A value is saved on the admin page but not in use, because its pair's
   * other half is not saved there (the pair then comes from the server).
   */
  savedButUnused: boolean;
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

/** How one setting resolved, before it is shaped for the admin page. */
interface Resolution {
  value: unknown;
  source: SettingSource;
  serverVariable: string | null;
  row: StoredRow | null;
  unreadable: boolean;
  savedButUnused: boolean;
}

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

  /** The saved value of one setting, if there is a row and it can be read. */
  private readSaved(key: PlatformSettingKey, rows: StoredRow[]) {
    const definition = PLATFORM_SETTINGS[key];
    const row = rows.find((candidate) => candidate.key === key) ?? null;
    if (!row) return { row, value: null, unreadable: false };
    try {
      const raw = row.isSecret ? decryptCredential(row.value) : row.value;
      return { row, value: definition.parse(raw), unreadable: false };
    } catch {
      // The credential key changed since this was saved. Fall back to the
      // server's value rather than failing payments or sign-in, and say so on the page.
      console.error(`[settings] could not read saved ${key}; using the server value`);
      return { row, value: null, unreadable: true };
    }
  }

  /** One server variable's value for a setting, if it is set and usable. */
  private readEnv(key: PlatformSettingKey, envVar: string) {
    const raw = this.env()[envVar];
    // Build placeholders (e.g. "re_placeholder") are never real values.
    return raw && !raw.includes('placeholder') ? PLATFORM_SETTINGS[key].parse(raw) : null;
  }

  /** A setting on its own: admin page, then each server variable, then the default. */
  private resolveSingle(key: PlatformSettingKey, rows: StoredRow[]): Resolution {
    const definition = PLATFORM_SETTINGS[key];
    const saved = this.readSaved(key, rows);
    const base = { row: saved.row, unreadable: saved.unreadable, savedButUnused: false };
    if (saved.value != null) return { ...base, value: saved.value, source: 'admin', serverVariable: null };
    for (const envVar of definition.envVars) {
      const value = this.readEnv(key, envVar);
      if (value != null) return { ...base, value, source: 'server', serverVariable: envVar };
    }
    if (definition.defaultValue != null) return { ...base, value: definition.defaultValue, source: 'default', serverVariable: null };
    return { ...base, value: null, source: 'unset', serverVariable: null };
  }

  /**
   * A pair: both saved on the admin page, else the first matching pair of
   * server variables where both are set, else neither (unset).
   */
  private resolvePair([first, second]: readonly [PlatformSettingKey, PlatformSettingKey], rows: StoredRow[]) {
    const saved = [this.readSaved(first, rows), this.readSaved(second, rows)] as const;
    const result = (values: readonly [unknown, unknown], source: SettingSource, serverVariables: readonly [string | null, string | null]) =>
      ([first, second] as const).map((key, index) => [
        key,
        {
          value: values[index],
          source,
          serverVariable: serverVariables[index],
          row: saved[index].row,
          unreadable: saved[index].unreadable,
          // A saved half is unused whenever the pair is not the admin pair.
          savedButUnused: source !== 'admin' && saved[index].row != null && !saved[index].unreadable,
        } satisfies Resolution,
      ] as const);

    if (saved[0].value != null && saved[1].value != null) return result([saved[0].value, saved[1].value], 'admin', [null, null]);

    const firstVars = PLATFORM_SETTINGS[first].envVars;
    const secondVars = PLATFORM_SETTINGS[second].envVars;
    for (let index = 0; index < Math.min(firstVars.length, secondVars.length); index += 1) {
      const values = [this.readEnv(first, firstVars[index]), this.readEnv(second, secondVars[index])] as const;
      if (values[0] != null && values[1] != null) return result(values, 'server', [firstVars[index], secondVars[index]]);
    }
    return result([null, null], 'unset', [null, null]);
  }

  /** Every setting resolved from one read of the saved rows. */
  private resolveAll(rows: StoredRow[]): Map<PlatformSettingKey, Resolution> {
    const resolved = new Map<PlatformSettingKey, Resolution>();
    for (const pair of SETTING_PAIRS) {
      for (const [key, resolution] of this.resolvePair(pair, rows)) resolved.set(key, resolution);
    }
    for (const key of PLATFORM_SETTING_KEYS) {
      if (!resolved.has(key)) resolved.set(key, this.resolveSingle(key, rows));
    }
    return resolved;
  }

  /** Current values for the server's own use (secrets in clear). */
  async resolve(): Promise<ResolvedPlatformSettings> {
    const resolved = this.resolveAll(await this.rows());
    return Object.fromEntries(PLATFORM_SETTING_KEYS.map((key) => [key, resolved.get(key)!.value])) as ResolvedPlatformSettings;
  }

  /** What the admin page shows: sources and hints, never a secret in full. */
  async view(): Promise<PlatformSettingView[]> {
    const resolved = this.resolveAll(await this.rows());
    return PLATFORM_SETTING_KEYS.map((key) => {
      const definition = PLATFORM_SETTINGS[key];
      const { value, source, serverVariable, row, unreadable, savedButUnused } = resolved.get(key)!;
      const pair = SETTING_PAIRS.find((candidate) => candidate.includes(key));
      return {
        key,
        label: definition.label,
        group: definition.group,
        input: definition.input,
        secret: definition.secret,
        source,
        serverVariable,
        pairedWith: pair ? pair.find((member) => member !== key)! : null,
        savedButUnused,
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
