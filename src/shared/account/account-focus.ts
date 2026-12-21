/**
 * Account focus: what a person mainly signed up to do.
 *
 * Mirrors the Prisma `AccountFocus` enum so client code (sign-up, routing,
 * navigation) can use it without importing `@prisma/client`. Keep the two
 * lists in step; `account-focus.test.ts` checks they match.
 */
export const ACCOUNT_FOCUSES = ['TEAM', 'FREELANCE'] as const;
export type AccountFocus = (typeof ACCOUNT_FOCUSES)[number];

/** Every account that predates the choice, or skips it, is a team account. */
export const DEFAULT_ACCOUNT_FOCUS: AccountFocus = 'TEAM';

/**
 * Marketing links pre-select the freelancer path with `?as=freelancer` so the
 * URL reads naturally; the query value is mapped to the enum here only.
 */
export const ACCOUNT_FOCUS_QUERY_PARAM = 'as';
export const FREELANCER_QUERY_VALUE = 'freelancer';

export function isAccountFocus(value: unknown): value is AccountFocus {
  return typeof value === 'string' && (ACCOUNT_FOCUSES as readonly string[]).includes(value);
}

/** Read the sign-up choice from a query value; anything unknown means team. */
export function accountFocusFromQuery(value: string | null | undefined): AccountFocus {
  return value === FREELANCER_QUERY_VALUE ? 'FREELANCE' : DEFAULT_ACCOUNT_FOCUS;
}

/** Narrow an untrusted value (session, API) to a known focus, defaulting to team. */
export function toAccountFocus(value: unknown): AccountFocus {
  return isAccountFocus(value) ? value : DEFAULT_ACCOUNT_FOCUS;
}
