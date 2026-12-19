import { MATCH_CANDIDATE_RESOLVE_MS } from "@/core/matchPassTransition";

/**
 * Pass/Ripple chrome: independent of bottom photo sharpen (MATCH_CANDIDATE_RESOLVE_MS).
 *
 * Previously, actions stayed unmounted while `matchActionsRevealed` waited for
 * `Photo.onSoftReady` → `onIncomingSoftReady`, which often fired from `beginSharpen`
 * on HD `onLoad` — i.e. after max(HD, 1000ms), so ~1s perceived hide on device.
 */
export const MATCH_PASS_ACTIONS_HIDE_MS = Math.round(MATCH_CANDIDATE_RESOLVE_MS / 2);

export function matchPassActionsRevealAtMs(passTapMs: number): number {
  return passTapMs + MATCH_PASS_ACTIONS_HIDE_MS;
}

export type MatchPassActionsVisibilityEvent =
  | { atMs: number; kind: "pass_tap" }
  | { atMs: number; kind: "actions_reveal" }
  | { atMs: number; kind: "incoming_soft_ready" }
  | { atMs: number; kind: "incoming_hd_sharp" };

export function simulateMatchPassActionsVisibility(input: {
  passTapMs: number;
  /** When deck-preview (or inline) fires Photo `onSoftReady` / preview onLoad. */
  incomingSoftReadyMs: number;
  /** When HD sharpens (max(load, MATCH_CANDIDATE_RESOLVE_MS) from preview paint). */
  incomingHdSharpMs: number;
}): { atMs: number; actionsVisible: boolean; gate: string }[] {
  const revealAt = matchPassActionsRevealAtMs(input.passTapMs);
  const events: MatchPassActionsVisibilityEvent[] = [
    { atMs: input.passTapMs, kind: "pass_tap" },
    { atMs: revealAt, kind: "actions_reveal" },
    { atMs: input.incomingSoftReadyMs, kind: "incoming_soft_ready" },
    { atMs: input.incomingHdSharpMs, kind: "incoming_hd_sharp" },
  ].sort((a, b) => a.atMs - b.atMs);

  const log: { atMs: number; actionsVisible: boolean; gate: string }[] = [];
  let visible = true;
  let gate = "idle";

  for (const event of events) {
    if (event.kind === "pass_tap") {
      visible = false;
      gate = "pass_tap_timer";
    } else if (event.kind === "actions_reveal") {
      visible = true;
      gate = "pass_tap_timer";
    }
    log.push({ atMs: event.atMs, actionsVisible: visible, gate });
  }
  return log;
}