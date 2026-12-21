/**
 * Invitation-related constants.
 *
 * Centralised so the invitation logic never hard-codes TTLs or role names.
 */

/** How long an invitation stays valid before it expires (24 hours). */
export const INVITATION_TTL_HOURS = 24;

/** Roles that can issue workspace invitations. */
export const INVITATION_ISSUER_ROLES = ['OWNER', 'ADMIN'] as const;

/** Roles an invitation can offer to a new member. */
export const INVITATION_ROLES = ['ADMIN', 'MEMBER', 'VIEWER'] as const;

/** Length of the generated invitation token (URL-safe hex). */
export const INVITATION_TOKEN_LENGTH = 48;

/**
 * Resend limits. A resend emails a fresh link, so these stop an admin (or a
 * stolen session) from flooding someone's inbox:
 *   - one resend per invitation per cooldown window, and
 *   - a cap on resends per person per hour across all invitations.
 * The counters are in-memory (see src/lib/rate-limit.ts), so on several
 * server instances each instance applies its own limit.
 */
export const INVITATION_RESEND_COOLDOWN_MS = 60_000;
export const INVITATION_RESENDS_PER_HOUR = 10;
