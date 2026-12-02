/**
 * Rate-limit for the OS-denied notifications nudge (Android cannot re-prompt).
 * At most once every 3 days; stop after 3 "Not now" taps. Pure logic — storage
 * lives in device/pushDeniedNudgePrefs.ts.
 */

export const PUSH_DENIED_NUDGE_INTERVAL_MS = 3 * 24 * 60 * 60 * 1000;
export const PUSH_DENIED_NUDGE_MAX_NOT_NOW = 3;

export type PushDeniedNudgeState = {
  /** Epoch ms of the last time the popup was shown. */
  lastShownAt: number | null;
  /** How many times the person tapped Not now. */
  notNowCount: number;
};

export const EMPTY_PUSH_DENIED_NUDGE: PushDeniedNudgeState = {
  lastShownAt: null,
  notNowCount: 0,
};

/** True when we may show the settings nudge again. */
export function shouldOfferPushDeniedNudge(
  state: PushDeniedNudgeState,
  now: number,
): boolean {
  if (state.notNowCount >= PUSH_DENIED_NUDGE_MAX_NOT_NOW) return false;
  if (
    state.lastShownAt != null &&
    Number.isFinite(state.lastShownAt) &&
    now - state.lastShownAt < PUSH_DENIED_NUDGE_INTERVAL_MS
  ) {
    return false;
  }
  return true;
}

export function afterPushDeniedNudgeShown(
  state: PushDeniedNudgeState,
  now: number,
): PushDeniedNudgeState {
  return { ...state, lastShownAt: now };
}

export function afterPushDeniedNotNow(
  state: PushDeniedNudgeState,
): PushDeniedNudgeState {
  return {
    ...state,
    notNowCount: Math.min(
      PUSH_DENIED_NUDGE_MAX_NOT_NOW,
      Math.max(0, state.notNowCount) + 1,
    ),
  };
}

export const PUSH_DENIED_NUDGE_TITLE = "Turn on notifications";
export const PUSH_DENIED_NUDGE_BODY =
  "So you know when someone ripples you — and when you catch a Wave.";
export const PUSH_DENIED_NUDGE_OPEN_SETTINGS = "Open settings";
export const PUSH_DENIED_NUDGE_NOT_NOW = "Not now";
