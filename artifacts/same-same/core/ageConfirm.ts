/**
 * SameWave is 18+ only (Chris approved 23 Dec 2026).
 * Account creation requires an explicit confirmation. Returning sign-in does not.
 */
export const AGE_CONFIRM_MARKER = "samewave-18-plus-signup";

export const AGE_CONFIRM_LABEL = "I confirm I am 18 or older";

export const AGE_CONFIRM_REQUIRED =
  "Confirm you are 18 or older to create an account.";

/** Public Privacy Policy URL shown next to the 18+ confirmation. */
export const PRIVACY_POLICY_URL = "https://samewave.onrender.com/privacy";

export function canCreateAccount(ageConfirmed: boolean): boolean {
  return ageConfirmed === true;
}
