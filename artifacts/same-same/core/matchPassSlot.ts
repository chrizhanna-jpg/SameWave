import type { Candidate } from "@/core/types";

/** One bottom half of Match while Pass morph is active (or immediately after tap). */
export type MatchPassBottomPhase =
  | "idle"
  | "hold"
  | "incoming_loading"
  | "incoming_preview"
  | "incoming_hd"
  | "morphing_out";

export type MatchPassSlotState = {
  phase: MatchPassBottomPhase;
  /** Outgoing blurred hold is still composited (opacity > 0). */
  outgoingVisible: boolean;
  /** Incoming layer has deck-preview or inline data: pixels on screen. */
  incomingPreviewVisible: boolean;
  /** Incoming HD is revealed (blurIn or static). */
  incomingHdVisible: boolean;
};

/** True when at least one photographic layer should cover the dark Match canvas. */
export function matchPassSlotHasCoverage(slot: MatchPassSlotState): boolean {
  if (slot.phase === "idle") return true;
  if (slot.outgoingVisible) return true;
  if (slot.incomingPreviewVisible) return true;
  if (slot.incomingHdVisible) return true;
  return false;
}

export type MatchBottomPaintLayer =
  | "none"
  | "deck_preview"
  | "public_preview_uri"
  | "inline_preview"
  | "hd"
  | "outgoing_preview";

export type MatchBottomCoverageState = {
  /** Bottom slot has visible pixels (never bare match canvas). */
  covered: boolean;
  layers: MatchBottomPaintLayer[];
};

/** Pure coverage for first open + Pass without React. */
export function matchBottomCoverage(input: {
  candidateKnown: boolean;
  blurPreview: boolean;
  previewPainted: boolean;
  hdPainted: boolean;
  passOutgoing: boolean;
  outgoingPreviewPainted: boolean;
  outgoingAuthedHd: boolean;
}): MatchBottomCoverageState {
  const layers: MatchBottomPaintLayer[] = [];
  if (input.passOutgoing && input.outgoingPreviewPainted) {
    layers.push("outgoing_preview");
  }
  if (input.candidateKnown && input.blurPreview && input.previewPainted) {
    layers.push(input.hdPainted ? "hd" : "deck_preview");
  } else if (input.candidateKnown && input.hdPainted) {
    layers.push("hd");
  }
  return { covered: layers.length > 0, layers };
}

/** Outgoing hold must never depend on authed HD after the voter passed. */
export function passOutgoingMayFetchAuthedHd(outgoingUsesBlurHoldSide: boolean): boolean {
  return !outgoingUsesBlurHoldSide;
}

export type MatchPassTapSimEvent =
  | { atMs: number; kind: "tap" }
  | { atMs: number; kind: "advance_index" }
  | { atMs: number; kind: "incoming_preview_load" }
  | { atMs: number; kind: "incoming_hd_load" }
  | { atMs: number; kind: "morph_complete" }
  | { atMs: number; kind: "pass_api_complete" };

export type MatchPassTapSimInput = {
  passApiDelayMs: number;
  previewLoadDelayMs: number;
  hdLoadDelayMs: number;
  /** Optimistic advance immediately on tap (intended behaviour). */
  optimisticAdvance: boolean;
  /** Hold keeps blurPreview so the outgoing preview/HD stack never blanks. */
  holdKeepsPreview: boolean;
};

/**
 * Discrete timeline for Match Pass — asserts we never enter a state with no
 * coverage while a morph is active or the pass API is in flight.
 */
export function simulateMatchPassTap(
  input: MatchPassTapSimInput,
): { atMs: number; slot: MatchPassSlotState; covered: boolean }[] {
  const events: MatchPassTapSimEvent[] = [
    { atMs: 0, kind: "tap" },
    ...(input.optimisticAdvance
      ? [{ atMs: 0, kind: "advance_index" as const }]
      : [{ atMs: input.passApiDelayMs, kind: "advance_index" as const }]),
    { atMs: input.previewLoadDelayMs, kind: "incoming_preview_load" },
    { atMs: input.hdLoadDelayMs, kind: "incoming_hd_load" },
    {
      atMs: Math.max(input.previewLoadDelayMs, input.hdLoadDelayMs) + 320,
      kind: "morph_complete",
    },
    { atMs: input.passApiDelayMs, kind: "pass_api_complete" },
  ].sort((a, b) => a.atMs - b.atMs || eventOrder(a.kind) - eventOrder(b.kind));

  let passOutgoing = false;
  let outgoingVisible = false;
  let incomingPreviewVisible = false;
  let incomingHdVisible = false;
  let morphing = false;
  const log: { atMs: number; slot: MatchPassSlotState; covered: boolean }[] = [];

  const emit = (atMs: number, phase: MatchPassBottomPhase) => {
    const slot: MatchPassSlotState = {
      phase,
      outgoingVisible,
      incomingPreviewVisible,
      incomingHdVisible,
    };
    log.push({ atMs, slot, covered: matchPassSlotHasCoverage(slot) });
  };

  for (const ev of events) {
    switch (ev.kind) {
      case "tap":
        passOutgoing = true;
        outgoingVisible = true;
        morphing = false;
        incomingPreviewVisible = false;
        incomingHdVisible = false;
        emit(ev.atMs, "hold");
        break;
      case "advance_index":
        if (!passOutgoing) break;
        emit(ev.atMs, "incoming_loading");
        break;
      case "incoming_preview_load":
        incomingPreviewVisible = true;
        morphing = true;
        emit(ev.atMs, "incoming_preview");
        break;
      case "incoming_hd_load":
        incomingHdVisible = true;
        emit(ev.atMs, "incoming_hd");
        break;
      case "morph_complete":
        outgoingVisible = false;
        passOutgoing = false;
        emit(ev.atMs, "idle");
        break;
      case "pass_api_complete":
        break;
      default:
        break;
    }
  }

  return log;
}

function eventOrder(kind: MatchPassTapSimEvent["kind"]): number {
  switch (kind) {
    case "tap":
      return 0;
    case "advance_index":
      return 1;
    case "incoming_preview_load":
      return 2;
    case "incoming_hd_load":
      return 3;
    case "morph_complete":
      return 4;
    case "pass_api_complete":
      return 5;
    default:
      return 9;
  }
}

/** Next deck index for an optimistic Pass tap (pure). */
export function optimisticPassAdvanceIndex(
  currentIndex: number,
  deck: Candidate[],
): number | null {
  const next = currentIndex + 1;
  return next < deck.length ? next : null;
}

/** First open on a slow link: preview must paint before HD. */
export function simulateMatchFirstOpen(input: {
  deckArrivesMs: number;
  /** Inline `data:` preview ships with the candidates response. */
  inlinePreviewAtDeck: boolean;
  previewLoadMs: number;
  hdLoadMs: number;
}): { atMs: number; covered: boolean }[] {
  const steps: { atMs: number; covered: boolean }[] = [];
  const emit = (atMs: number, previewPainted: boolean, hdPainted: boolean) => {
    const cov = matchBottomCoverage({
      candidateKnown: atMs >= input.deckArrivesMs,
      blurPreview: true,
      previewPainted,
      hdPainted,
      passOutgoing: false,
      outgoingPreviewPainted: false,
      outgoingAuthedHd: false,
    });
    steps.push({ atMs, covered: cov.covered });
  };
  emit(0, false, false);
  emit(
    input.deckArrivesMs,
    input.inlinePreviewAtDeck,
    false,
  );
  emit(
    Math.max(input.deckArrivesMs, input.previewLoadMs),
    input.inlinePreviewAtDeck || input.previewLoadMs >= input.deckArrivesMs,
    false,
  );
  emit(
    Math.max(input.deckArrivesMs, input.hdLoadMs),
    true,
    true,
  );
  return steps;
}

/** Pass tap while incoming preview is slow; outgoing must stay on public preview. */
export function simulatePassAuthDeniedOutgoing(input: {
  tapMs: number;
  incomingPreviewMs: number;
}): { atMs: number; covered: boolean; fetchesAuthedOutgoing: boolean }[] {
  const steps: { atMs: number; covered: boolean; fetchesAuthedOutgoing: boolean }[] = [];
  const emit = (atMs: number, previewPainted: boolean, incomingPreview: boolean) => {
    const pass = atMs >= input.tapMs;
    const cov = matchBottomCoverage({
      candidateKnown: true,
      blurPreview: true,
      previewPainted: incomingPreview,
      hdPainted: false,
      passOutgoing: pass,
      outgoingPreviewPainted: pass,
      outgoingAuthedHd: false,
    });
    steps.push({
      atMs,
      covered: cov.covered,
      fetchesAuthedOutgoing: pass ? passOutgoingMayFetchAuthedHd(true) : false,
    });
  };
  emit(0, true, true);
  emit(input.tapMs, true, true);
  emit(input.tapMs + 1, true, false);
  emit(input.incomingPreviewMs, true, true);
  return steps;
}