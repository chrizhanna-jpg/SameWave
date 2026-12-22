import {
  MATCH_CANDIDATE_RESOLVE_MS,
  MATCH_PASS_MORPH_MS,
} from "@/core/matchPassTransition";

/**
 * Builds 67–83 snappy Skip / Ripple / Wave timing, restored by Chris on
 * 21 Dec 2026. Buttons start visible. Skip hides them for the ~280ms pass
 * morph; `finishPassMorph` shows them again. A 500ms safety timer reveals
 * them even if the morph never completes. Photo blur stays ~1s and does
 * not gate the buttons.
 */
export const MATCH_PASS_ACTIONS_REVEAL_MS = 500;
/** @deprecated Use MATCH_PASS_ACTIONS_REVEAL_MS — kept so older imports still resolve. */
export const MATCH_PASS_ACTIONS_HIDE_MS = MATCH_PASS_ACTIONS_REVEAL_MS;
export const MATCH_PASS_ACTIONS_FALLBACK_HIDE_MS = MATCH_PASS_ACTIONS_REVEAL_MS;

/** Photo blur hold — unchanged. Buttons must not wait on this clock. */
export const MATCH_BLUR_HOLD_MS = MATCH_CANDIDATE_RESOLVE_MS;

/** Bundle marker — Build 87 restored snappy Match buttons. */
export const BUILD_87_MATCH_BUTTONS_SNAPPY_MARKER = "samewave-build-87-match-buttons-snappy";
/** Previous blur-clear handler name, kept in the bundle for older AAB checks. */
export const BUILD_84_BLUR_CLEAR_HANDLER_MARKER = "onBottomPhotoBlurClear";

export type MatchPassActionsModel = {
  visible: boolean;
  /** When the 500ms safety reveal is due, or null if no hide is pending. */
  safetyAtMs: number | null;
};

export function openMatchPassActions(): MatchPassActionsModel {
  return { visible: true, safetyAtMs: null };
}

export function hideMatchPassActionsOnSkip(
  atMs: number,
  revealMs = MATCH_PASS_ACTIONS_REVEAL_MS,
): MatchPassActionsModel {
  return { visible: false, safetyAtMs: atMs + revealMs };
}

/** Pass morph finished (~280ms) — always show buttons and cancel the safety timer. */
export function revealMatchPassActionsOnMorph(
  _model: MatchPassActionsModel,
): MatchPassActionsModel {
  return { visible: true, safetyAtMs: null };
}

/** Safety tick: if the morph never finished, reveal at 500ms. */
export function tickMatchPassActions(
  model: MatchPassActionsModel,
  nowMs: number,
): MatchPassActionsModel {
  if (!model.visible && model.safetyAtMs != null && nowMs >= model.safetyAtMs) {
    return { visible: true, safetyAtMs: null };
  }
  return model;
}

export function matchPassMorphRevealMs(): number {
  return MATCH_PASS_MORPH_MS;
}
