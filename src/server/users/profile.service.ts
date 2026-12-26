import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { db } from '@/server/db/client';
import { AuthError } from '@/server/auth/authorization';
import { BCRYPT_ROUNDS, NAME_MAX_LENGTH } from '@/lib/auth.constants';
import { passwordSchema } from '@/lib/password-policy';
import { audit } from '@/server/audit/log';
import { isValidTimeZone } from '@/shared/time/time-zone';

/** Maximum length of a free-text job title (matches onboarding). */
const JOB_TITLE_MAX_LENGTH = 80;
/** Avatar colours are hex values such as "#FE8029". */
const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

/** Fields a signed-in user may change on their own profile. */
export const updateProfileSchema = z
  .object({
    name: z.string().trim().min(1, 'Name is required').max(NAME_MAX_LENGTH, 'Name is too long').optional(),
    jobTitle: z.string().trim().max(JOB_TITLE_MAX_LENGTH, 'Job title is too long').optional(),
    avatarColor: z.string().regex(HEX_COLOR, 'Invalid avatar colour').optional(),
    /** IANA zone such as "Asia/Tokyo". */
    timezone: z.string().max(64).refine(isValidTimeZone, 'Unknown time zone').optional(),
    /**
     * How `timezone` was chosen:
     *  - 'auto'   reported by the browser in the background; ignored once the
     *             person has picked a zone by hand
     *  - 'manual' picked in Settings; stops the automatic updates
     *  - 'device' "use my device's time zone" in Settings; resumes them
     */
    timezoneSource: z.enum(['auto', 'manual', 'device']).optional(),
    checkInsEnabled: z.boolean().optional(),
  })
  .refine(input => Object.keys(input).length > 0, { message: 'Nothing to update' });

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: passwordSchema,
});

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

const profileSelect = { id: true, name: true, email: true, jobTitle: true, avatarColor: true, timezone: true, timezoneManual: true, checkInsEnabled: true } as const;

/** Update the caller's own profile. Email changes are deliberately not allowed here. */
export async function updateOwnProfile(userId: string, input: UpdateProfileInput) {
  const { timezone, timezoneSource = 'manual' } = input;
  const timezoneData = timezone === undefined || timezoneSource === 'auto'
    ? {}
    : { timezone, timezoneManual: timezoneSource === 'manual' };

  // A browser report never overrides a zone picked by hand. One conditional
  // write keeps it race-free (no read-then-write).
  if (timezone !== undefined && timezoneSource === 'auto') {
    await db.user.updateMany({ where: { id: userId, timezoneManual: false }, data: { timezone } });
  }

  return db.user.update({
    where: { id: userId },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.jobTitle !== undefined ? { jobTitle: input.jobTitle || null } : {}),
      ...(input.avatarColor !== undefined ? { avatarColor: input.avatarColor } : {}),
      ...(input.checkInsEnabled !== undefined ? { checkInsEnabled: input.checkInsEnabled } : {}),
      ...timezoneData,
    },
    select: profileSelect,
  });
}

/** The caller's own settings, for the Settings page. */
export function getOwnProfile(userId: string) {
  return db.user.findUniqueOrThrow({ where: { id: userId }, select: profileSelect });
}

/**
 * Change the caller's password after re-checking the current one.
 *
 * Bumps sessionVersion, which signs the account out everywhere (this
 * session included), the same way a password reset does.
 */
export async function changeOwnPassword(userId: string, input: ChangePasswordInput): Promise<void> {
  const user = await db.user.findUnique({ where: { id: userId }, select: { passwordHash: true } });
  if (!user?.passwordHash) {
    throw new AuthError('This account has no password to change', 400);
  }
  const currentMatches = await bcrypt.compare(input.currentPassword, user.passwordHash);
  if (!currentMatches) {
    await audit({ userId, action: 'password_change_failed', meta: { reason: 'wrong_current_password' } });
    throw new AuthError('Current password is incorrect', 400);
  }
  if (await bcrypt.compare(input.newPassword, user.passwordHash)) {
    throw new AuthError('Choose a password you have not used for this account', 400);
  }

  const passwordHash = await bcrypt.hash(input.newPassword, BCRYPT_ROUNDS);
  await db.user.update({
    where: { id: userId },
    data: { passwordHash, sessionVersion: { increment: 1 } },
  });
  await audit({ userId, action: 'password_changed', meta: { method: 'settings' } });
}
