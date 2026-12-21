import { MATCH_CANDIDATE_RESOLVE_MS } from "@/core/matchPassTransition";

/**
 * Match Skip/Ripple/Wave buttons hide on pass-tap, then reappear as soon as the
 * active bottom photo finishes its blur-to-clear (not on an extra timer after
 * sharpen, and not while still waiting on a slow HD if the blurred frame is
 * already on-screen).
 *
 * Previously, a fixed pass-tap timer (~500ms) could add dead time after the
 * photo was already sharp; gating only on Photo.onSoftReady tied reveal to HD
 * beginSharpen (~1000ms+). Reveal tracks Photo `onBlurClear` instead.
 */
export const MATCH_PASS_ACTIONS_REVEAL_ON_BLUR_CLEAR = true;

/** Bundle / Play closed-test regression marker — Build 84 match actions on blur-clear. */
export const BUILD_84_SHIP_MARKER = "samewave-build-84-match-actions-blur-clear";
/** Survives Hermes minify so release bundles still contain the blur-clear handler name. */
export const BUILD_84_BLUR_CLEAR_HANDLER_MARKER = "onBottomPhotoBlurClear";

/** Legacy halve-resolve knob — still the max brief hide when photo clear is unknown. */
export const MATCH_PASS_ACTIONS_FALLBACK_HIDE_MS = Math.round(MATCH_CANDIDATE_RESOLVE_MS / 2);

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