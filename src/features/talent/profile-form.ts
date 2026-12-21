import { DEFAULT_PAYMENT_CURRENCY, isPaymentCurrency, type PaymentCurrency } from '@/shared/payments/currency';
import type {
  AvailabilityStatus,
  ProficiencyLevel,
  RateType,
  RemotePreference,
  SkillOption,
} from './types';

/**
 * Option lists and small helpers shared by every form that edits a
 * professional profile (the full editor and the freelancer guided setup), so
 * the two can never offer different choices for the same field.
 */
export const PROFICIENCY_LEVELS: readonly ProficiencyLevel[] = ['BEGINNER', 'INTERMEDIATE', 'ADVANCED', 'EXPERT'];
export const AVAILABILITY_STATUSES: readonly AvailabilityStatus[] = ['AVAILABLE_NOW', 'AVAILABLE_SOON', 'LIMITED', 'UNAVAILABLE'];
export const REMOTE_PREFERENCES: readonly RemotePreference[] = ['REMOTE_ONLY', 'HYBRID', 'ONSITE', 'FLEXIBLE'];
export const RATE_TYPES: readonly RateType[] = ['HOURLY', 'FIXED', 'NEGOTIABLE'];

/** Level given to a newly added skill; people can change it in the editor. */
export const DEFAULT_SKILL_PROFICIENCY: ProficiencyLevel = 'INTERMEDIATE';

/** Mirrors the server limits in profile.schemas.ts. */
export const MAX_PROFILE_ROLES = 5;
export const MAX_PROFILE_SKILLS = 30;
export const MIN_PUBLISHABLE_BIO_LENGTH = 80;

/** Rate types that need a minimum and maximum amount before publishing. */
export function rateTypeNeedsAmounts(rateType: RateType | '' | null | undefined): boolean {
  return rateType === 'HOURLY' || rateType === 'FIXED';
}

/**
 * The currency a profile form starts with. Clients pay only in supported
 * currencies, so an older profile saved in another currency is offered the
 * default instead; saving the form then moves it over.
 */
export function profileFormCurrency(saved: string | null | undefined): PaymentCurrency {
  return isPaymentCurrency(saved) ? (saved!.toUpperCase() as PaymentCurrency) : DEFAULT_PAYMENT_CURRENCY;
}

/** The person's own time zone, as their browser reports it. */
export function deviceTimezone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

/** Skills grouped by category, in the order the server returned them. */
export function groupSkillsByCategory(skills: SkillOption[]): Array<[string, SkillOption[]]> {
  const grouped = new Map<string, SkillOption[]>();
  for (const skill of skills) {
    grouped.set(skill.category, [...(grouped.get(skill.category) ?? []), skill]);
  }
  return [...grouped.entries()];
}

/** Empty form fields become null; anything else becomes a number. */
export function numberOrNull(value: string): number | null {
  return value.trim() === '' ? null : Number(value);
}
