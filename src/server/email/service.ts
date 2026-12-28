import { EMAIL_FROM, EMAIL_BRAND_COLOR } from './constants';
import { sendWithResend } from './resend';
import { escapeHtml } from './escape-html';
import { INVITATION_TTL_HOURS } from '@/server/invitations/constants';

/**
 * Transactional email service backed by the Resend HTTP API.
 *
 * Authentication, invitation, and workspace code depend only on sendEmail,
 * keeping provider details isolated at this transport boundary.
 */
export interface EmailParams {
  to: string;
  subject: string;
  /** Plain-text body. */
  text: string;
  /** Optional HTML body. If omitted, the text version is sent. */
  html?: string;
  /** Optional reply-to address, e.g. the sender of a contact message. */
  replyTo?: string;
  /** Extra headers, e.g. List-Unsubscribe on optional emails. */
  headers?: Record<string, string>;
}

/**
 * Send an email. Returns true on success and false on provider failure.
 *
 * Production fails closed when RESEND_API_KEY is missing. Development logs
 * only envelope metadata so verification and reset tokens never reach logs.
 */
export async function sendEmail(params: EmailParams): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY?.trim();

  if (!apiKey) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error(
        'Transactional email provider (Resend) is not configured. '
        + 'Set RESEND_API_KEY in the production environment.',
      );
    }

    // Development fallback intentionally excludes token-bearing message bodies.
    console.log('[email] (dev mode — RESEND_API_KEY is not configured)');
    console.log('  To:      ', params.to);
    console.log('  From:    ', EMAIL_FROM);
    console.log('  Subject: ', params.subject);
    return true;
  }

  try {
    await sendWithResend({
      from: EMAIL_FROM,
      to: params.to,
      subject: params.subject,
      text: params.text,
      ...(params.html ? { html: params.html } : {}),
      ...(params.replyTo ? { reply_to: params.replyTo } : {}),
      ...(params.headers ? { headers: params.headers } : {}),
    }, apiKey);
    return true;
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown Resend error';
    console.error('[email] Resend send failed:', message);
    return false;
  }
}

/**
 * Send a verification email with a token link.
 *
 * The link points to the frontend verification page, which will POST the
 * token to /api/auth/verify-email.
 */
export async function sendVerificationEmail(
  email: string,
  token: string,
  baseUrl: string,
): Promise<boolean> {
  const link = `${baseUrl}/verify-email?token=${token}`;
  return sendEmail({
    to: email,
    subject: 'Verify your Swifter Manager email',
    text: `Welcome to Swifter Manager!\n\nPlease verify your email address by clicking the link below:\n\n${link}\n\nThis link expires in 24 hours.\n\nIf you didn't create an account, you can safely ignore this email.`,
    html: `
      <div style="font-family: sans-serif; max-width: 480px; margin: 0 auto;">
        <h2 style="color: ${EMAIL_BRAND_COLOR};">Welcome to Swifter Manager!</h2>
        <p>Please verify your email address by clicking the button below:</p>
        <p style="margin: 24px 0;">
          <a href="${link}" style="background: ${EMAIL_BRAND_COLOR}; color: #fff; padding: 12px 24px; border-radius: 8px; text-decoration: none; display: inline-block;">Verify Email</a>
        </p>
        <p style="color: #6B7280; font-size: 13px;">This link expires in 24 hours.</p>
        <p style="color: #6B7280; font-size: 13px;">If you didn't create an account, you can safely ignore this email.</p>
      </div>
    `,
  });
}

/**
 * Send a password reset email with a token link.
 *
 * The link points to the frontend reset page, which will POST the token +
 * new password to /api/auth/reset-password.
 */
export async function sendPasswordResetEmail(
  email: string,
  token: string,
  baseUrl: string,
): Promise<boolean> {
  const link = `${baseUrl}/reset-password?token=${token}`;
  return sendEmail({
    to: email,
    subject: 'Reset your Swifter Manager password',
    text: `We received a request to reset your Swifter Manager password.\n\nClick the link below to set a new password:\n\n${link}\n\nThis link expires in 1 hour.\n\nIf you didn't request a password reset, you can safely ignore this email.`,
    html: `
      <div style="font-family: sans-serif; max-width: 480px; margin: 0 auto;">
        <h2 style="color: ${EMAIL_BRAND_COLOR};">Reset your password</h2>
        <p>We received a request to reset your Swifter Manager password.</p>
        <p style="margin: 24px 0;">
          <a href="${link}" style="background: ${EMAIL_BRAND_COLOR}; color: #fff; padding: 12px 24px; border-radius: 8px; text-decoration: none; display: inline-block;">Reset Password</a>
        </p>
        <p style="color: #6B7280; font-size: 13px;">This link expires in 1 hour.</p>
        <p style="color: #6B7280; font-size: 13px;">If you didn't request a password reset, you can safely ignore this email.</p>
      </div>
    `,
  });
}

/**
 * Send a workspace invitation email with a token link.
 *
 * The link points to the frontend invitation accept page, which will
 * POST the token to /api/invitations/:token/accept.
 */
export async function sendInvitationEmail(
  email: string,
  token: string,
  workspaceName: string,
  baseUrl: string,
): Promise<boolean> {
  const link = `${baseUrl}/invitations/${token}`;
  return sendEmail({
    to: email,
    subject: `You're invited to join "${workspaceName}" on Swifter Manager`,
    text: `You've been invited to join "${workspaceName}" on Swifter Manager.\n\nClick the link below to accept the invitation:\n\n${link}\n\nThis invitation expires in ${INVITATION_TTL_HOURS} hours.\n\nIf you weren't expecting this invitation, you can safely ignore this email.`,
    html: `
      <div style="font-family: sans-serif; max-width: 480px; margin: 0 auto;">
        <h2 style="color: ${EMAIL_BRAND_COLOR};">You're invited to Swifter Manager!</h2>
        <p>You've been invited to join <strong>${escapeHtml(workspaceName)}</strong> on Swifter Manager.</p>
        <p style="margin: 24px 0;">
          <a href="${link}" style="background: ${EMAIL_BRAND_COLOR}; color: #fff; padding: 12px 24px; border-radius: 8px; text-decoration: none; display: inline-block;">Accept Invitation</a>
        </p>
        <p style="color: #6B7280; font-size: 13px;">This invitation expires in ${INVITATION_TTL_HOURS} hours.</p>
        <p style="color: #6B7280; font-size: 13px;">If you weren't expecting this invitation, you can safely ignore this email.</p>
      </div>
    `,
  });
}
