import type { BootStatus, CountryStatus } from "@/state/AppState";

/** Friendly copy fades in only after the post-sign-in wait exceeds this (ms). */
export const POST_SIGNIN_SLOW_HINT_DELAY_MS = 8_000;

export const POST_SIGNIN_SLOW_HINT_MESSAGE = "Taking a little longer than usual…";

/** Playwright / local screenshots only — skips Clerk shell in Routes. */
export function postSignInCaptureDevEnabled(): boolean {
  return (
    typeof __DEV__ !== "undefined" &&
    __DEV__ === true &&
    process.env.EXPO_PUBLIC_POST_SIGNIN_CAPTURE === "1"
  );
}

/**
 * True while the signed-in session is still loading profile / country from a cold
 * API. Keeps one branded overlay up instead of routing between gates.
 */
export function postSignInBootstrapPending(input: {
  signedIn: boolean;
  ready: boolean;
  country: CountryStatus;
  boot: BootStatus;
}): boolean {
  if (!input.signedIn) return false;
  if (input.boot === "loading" || input.boot === "slow" || input.boot === "failed") {
    return true;
  }
  if (!input.ready || input.country === "checking") return true;
  return false;
}

/** Backoff for quiet boot retries behind the post-sign-in overlay (ms). */
export function postSignInBootstrapRetryDelayMs(bootAttempt: number): number {
  const attempt = Math.max(0, bootAttempt);
  const base = 2_000;
  const cap = 30_000;
  const delay = base * 2 ** Math.min(attempt, 4);
  return Math.min(cap, delay);
}