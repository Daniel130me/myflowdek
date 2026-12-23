import { AVATAR_COLORS, DEFAULT_JOB_TITLE, FREELANCER_JOB_TITLE } from '@/lib/auth.constants';
import type { AccountFocus } from '@/shared/account/account-focus';

/**
 * Starting profile fields for a brand-new account, shared by email sign-up
 * and Google sign-up so both create the same kind of account.
 */
export function newAccountDefaults(accountFocus: AccountFocus) {
  return {
    avatarColor: AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)],
    jobTitle: accountFocus === 'FREELANCE' ? FREELANCER_JOB_TITLE : DEFAULT_JOB_TITLE,
    accountFocus,
  };
}
