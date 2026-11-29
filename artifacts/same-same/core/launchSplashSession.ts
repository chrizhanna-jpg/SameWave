/**
 * Once-per-JS-session gates for the opening splash overlay and its sound.
 * Survives RootLayout / LaunchSplash remounts (Strict Mode, Expo Go Fast
 * Refresh). A full process reload clears module state for a real cold start.
 */

let splashUiDone = false;
let splashStartedAtMs = 0;
let splashSoundConsumed = false;

/** True after the in-app splash overlay has finished once this session. */
export function peekLaunchSplashUiConsumed(): boolean {
  return splashUiDone;
}

/** Mark the overlay as finished so remounts skip it. */
export function markLaunchSplashUiConsumed(): void {
  splashUiDone = true;
}

/**
 * First call records the session start clock. Remounts reuse the same clock
 * so min/limit timers do not restart from zero.
 */
export function noteLaunchSplashStarted(nowMs: number = Date.now()): number {
  if (!splashStartedAtMs) splashStartedAtMs = nowMs;
  return splashStartedAtMs;
}

export function peekLaunchSplashStartedAtMs(): number {
  return splashStartedAtMs;
}

/** Remaining ms until the splash may dismiss (fonts-ready path). */
export function launchSplashMinRemainingMs(
  minMs: number,
  nowMs: number = Date.now(),
): number {
  const started = noteLaunchSplashStarted(nowMs);
  return Math.max(0, minMs - (nowMs - started));
}

/** Remaining ms until the hard splash cap. */
export function launchSplashLimitRemainingMs(
  limitMs: number,
  nowMs: number = Date.now(),
): number {
  const started = noteLaunchSplashStarted(nowMs);
  return Math.max(0, limitMs - (nowMs - started));
}

/**
 * Claim the launch swoosh. Returns true only for the first claim this session.
 * Call synchronously before any async audio work.
 */
export function tryClaimLaunchSplashSound(): boolean {
  if (splashSoundConsumed) return false;
  splashSoundConsumed = true;
  return true;
}

export function peekLaunchSplashSoundConsumed(): boolean {
  return splashSoundConsumed;
}

/** Test helper. */
export function resetLaunchSplashSessionForTests(): void {
  splashUiDone = false;
  splashStartedAtMs = 0;
  splashSoundConsumed = false;
}
