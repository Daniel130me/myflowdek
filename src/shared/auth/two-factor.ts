/**
 * Messages the sign-in step sends back for two-step sign-in. NextAuth passes
 * an error thrown in authorize() to the browser as `result.error`, so these
 * strings are the contract between the server and the login page.
 */
export const TWO_FACTOR_SIGN_IN_ERRORS = {
  /** Password was right; now ask for the code. */
  REQUIRED: 'TWO_FACTOR_REQUIRED',
  /** The code (or backup code) was wrong or already used. */
  INVALID: 'TWO_FACTOR_INVALID',
} as const;
