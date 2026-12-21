import {
  MATCH_CANDIDATE_RESOLVE_MS,
  MATCH_PREVIEW_CROSSFADE_MS,
} from "@/core/matchPassTransition";

/**
 * Match Skip/Ripple/Wave buttons hide on pass-tap, then reappear with the
 * sharp photo at the moment the blur disappears.
 *
 * Build 84 gated reveal on Photo `onBlurClear`, but that fired when the HD
 * blur hold ended — even if the blurred deck-preview was still covering the
 * frame — and a 500ms pass fallback brought the buttons back while the ~1s
 * blur hold was still running. Reveal now waits until the preview layer is
 * gone and the hold is done. The fallback is only a safety net after that
 * window, and `revealMatchActions` still mounts the buttons immediately
 * (no secondary opacity fade).
 */
export const MATCH_PASS_ACTIONS_REVEAL_ON_BLUR_CLEAR = true;

/** Bundle / Play closed-test regression marker — Build 84 match actions on blur-clear. */
export const BUILD_84_SHIP_MARKER = "samewave-build-84-match-actions-blur-clear";
/** Survives Hermes minify so release bundles still contain the blur-clear handler name. */
export const BUILD_84_BLUR_CLEAR_HANDLER_MARKER = "onBottomPhotoBlurClear";
/** Build 86 — buttons appear with the sharp photo as the blur disappears. */
export const BUILD_86_MATCH_BUTTONS_SYNC_MARKER = "samewave-build-86-match-buttons-sync";

/**
 * Safety reveal if Photo never reports visual clear. Must not beat the blur
 * hold + preview crossfade, or Skip shows the buttons while the photo is still soft.
 */
export const MATCH_PASS_ACTIONS_FALLBACK_HIDE_MS =
  MATCH_CANDIDATE_RESOLVE_MS + MATCH_PREVIEW_CROSSFADE_MS;

export function matchPassActionsRevealAtMs(input: {
  passTapMs: number;
  /** When the active bottom photo reports blur clear / sharp on-screen. */
  photoBlurClearMs: number;
}): number {
  return input.photoBlurClearMs;
}

export type MatchPassActionsVisibilityEvent =
  | { atMs: number; kind: "pass_tap" }
  | { atMs: number; kind: "photo_blur_clear" }
  | { atMs: number; kind: "incoming_soft_ready" }
  | { atMs: number; kind: "incoming_hd_sharp" };

export function simulateMatchPassActionsVisibility(input: {
  passTapMs: number;
  /** When deck-preview (or inline) fires Photo `onSoftReady` / preview onLoad. */
  incomingSoftReadyMs: number;
  /** When blur hold completes (parallel overlap clock). */
  photoBlurClearMs: number;
  /** When HD sharpens (max(load, MATCH_CANDIDATE_RESOLVE_MS) from preview paint). */
  incomingHdSharpMs: number;
}): { atMs: number; actionsVisible: boolean; gate: string }[] {
  const revealAt = matchPassActionsRevealAtMs({
    passTapMs: input.passTapMs,
    photoBlurClearMs: input.photoBlurClearMs,
  });
  const events: MatchPassActionsVisibilityEvent[] = [
    { atMs: input.passTapMs, kind: "pass_tap" },
    { atMs: revealAt, kind: "photo_blur_clear" },
    { atMs: input.incomingSoftReadyMs, kind: "incoming_soft_ready" },
    { atMs: input.incomingHdSharpMs, kind: "incoming_hd_sharp" },
  ].sort((a, b) => a.atMs - b.atMs);

  const log: { atMs: number; actionsVisible: boolean; gate: string }[] = [];
  let visible = true;
  let gate = "idle";

  for (const event of events) {
    if (event.kind === "pass_tap") {
      visible = false;
      gate = "await_photo_blur_clear";
    } else if (event.kind === "photo_blur_clear") {
      visible = true;
      gate = "photo_blur_clear";
    }
    log.push({ atMs: event.atMs, actionsVisible: visible, gate });
  }
  return log;
}

/** Regression guard: actions must not stay hidden long after the photo is sharp. */
export function matchPassActionsExtraDelayAfterPhotoClearMs(input: {
  photoBlurClearMs: number;
  actionsRevealMs: number;
}): number {
  return Math.max(0, input.actionsRevealMs - input.photoBlurClearMs);
}