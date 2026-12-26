import { z } from 'zod';

/**
 * Password policy for Swifter Manager.
 *
 * Two ways to pass:
 *   - a passphrase of PASSPHRASE_MIN_LENGTH+ characters, any characters; or
 *   - PASSWORD_MIN_LENGTH+ characters with at least three of four character
 *     classes (lowercase, uppercase, digit, symbol).
 *
 * Length adds far more guessing work than character mixing (NIST SP 800-63B
 * recommends length over composition rules), so a long passphrase such as
 * "green mango by the lagoon" is accepted as-is. Short passwords still need
 * the mix. Nothing that passed before is rejected now.
 */

export const PASSWORD_MIN_LENGTH = 8;

/** A password at least this long needs no particular mix of characters. */
export const PASSPHRASE_MIN_LENGTH = 12;

/** Character-class checks used by the policy. */
const hasLower = /[a-z]/;
const hasUpper = /[A-Z]/;
const hasDigit = /[0-9]/;
const hasSymbol = /[^a-zA-Z0-9]/;

/** Count how many of the four character classes are present. */
function characterClassCount(pw: string): number {
  let n = 0;
  if (hasLower.test(pw)) n++;
  if (hasUpper.test(pw)) n++;
  if (hasDigit.test(pw)) n++;
  if (hasSymbol.test(pw)) n++;
  return n;
}

/** Minimum number of character classes that must be present. */
const MIN_CLASSES = 3;

/**
 * Zod string schema that validates a password against the policy.
 * Use inside the registration/reset schemas.
 */
export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `Password must be at least ${PASSWORD_MIN_LENGTH} characters`)
  .refine((pw) => pw.length >= PASSPHRASE_MIN_LENGTH || characterClassCount(pw) >= MIN_CLASSES, {
    message: `Use ${PASSPHRASE_MIN_LENGTH}+ characters, or mix at least ${MIN_CLASSES} of: lowercase, uppercase, digit, symbol`,
  });

/** Human-readable description of the policy (for UI hints). */
export const PASSWORD_POLICY_HINT =
  `Use ${PASSPHRASE_MIN_LENGTH}+ characters (a short phrase works), or ${PASSWORD_MIN_LENGTH}+ mixing three of: lowercase, uppercase, numbers, symbols.`;
