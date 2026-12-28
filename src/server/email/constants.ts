const DEVELOPMENT_EMAIL_FROM = 'Swifter Manager <onboarding@resend.dev>';

/**
 * Sender address for transactional email.
 *
 * Production must use an address on a domain verified in Resend. A display
 * name may be included, for example: Swifter Manager <noreply@example.com>.
 * The Resend test sender is only a development fallback.
 */
function resolveEmailFrom(): string {
  const configured = process.env.EMAIL_FROM?.trim();
  if (configured) {
    return configured.includes('<') ? configured : 'Swifter Manager <' + configured + '>';
  }

  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      '[email] EMAIL_FROM must be set in production and must use a sender address on a verified Resend domain.',
    );
  }

  return DEVELOPMENT_EMAIL_FROM;
}

export const EMAIL_FROM = resolveEmailFrom();

/**
 * Public origin used to build invitation / verification / reset links.
 * Production requires APP_BASE_URL or NEXTAUTH_URL so emailed links never
 * point at localhost.
 */
export const APP_BASE_URL = process.env.APP_BASE_URL
  ?? process.env.NEXTAUTH_URL
  ?? devFallback('APP_BASE_URL (or NEXTAUTH_URL) must be set in production — emailed links would point at localhost.');

function devFallback(message: string): string {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('[email] ' + message);
  }
  return 'http://localhost:3000';
}

/** Token TTLs in hours. */
export const VERIFICATION_TOKEN_TTL_HOURS = 24;
export const PASSWORD_RESET_TOKEN_TTL_HOURS = 1;
export const EMAIL_CHANGE_TOKEN_TTL_HOURS = 24;

/** Token types stored in the VerificationToken.type column. */
export const TOKEN_TYPES = {
  EMAIL_VERIFICATION: 'email_verification',
  PASSWORD_RESET: 'password_reset',
  EMAIL_CHANGE: 'email_change',
} as const;

/** Email subject lines. */
export const EMAIL_SUBJECTS = {
  EMAIL_VERIFICATION: 'Verify your Swifter Manager email',
  PASSWORD_RESET: 'Reset your Swifter Manager password',
} as const;

/** Length of the generated token (URL-safe hex). */
export const TOKEN_LENGTH = 48;

/** Brand accent used inside email HTML bodies. */
export const EMAIL_BRAND_COLOR = '#C2410C';
