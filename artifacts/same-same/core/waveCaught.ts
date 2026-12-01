/**
 * Waves caught list — only pairs where someone else waved on the current
 * user's ripple (client list only). Chris waving on someone else's ripple
 * does not appear here. Does not change server Wave formation or push.
 */
import type { Offer, Wave } from "./types";
import { waveCreatedAt, waveTakenAtFallback } from "./waves";

export type WaveCaughtKind = "they_waved" | "mutual";

export type WaveCaughtItem = {
  kind: WaveCaughtKind;
  id: string;
  myPhotoId: string;
  theirPhotoId: string;
  myUri: string | null;
  theirUri: string | null;
  at: string | null;
  /** Pending inbox offer — open Match Offer a Wave / Pass. */
  offerId?: string;
  /** Mutual wave id — open /wave/[id]. */
  waveId?: string;
};

/**
 * Sample-only: when false, pending sample offers stay in Make a wave so
 * Waves caught can start empty. When true (or live offers), they sit in
 * Waves caught as they_waved. Live (non-preview) offers always use caught.
 */
let sampleTheyWavedInCaught = false;
const theyListeners = new Set<() => void>();

export function peekSampleTheyWavedInCaught(): boolean {
  return sampleTheyWavedInCaught;
}

export function armSampleTheyWavedInCaught(on = true) {
  sampleTheyWavedInCaught = on;
  for (const listener of theyListeners) listener();
}

export function subscribeSampleTheyWavedInCaught(listener: () => void): () => void {
  theyListeners.add(listener);
  return () => {
    theyListeners.delete(listener);
  };
}

/** Test helper. */
export function resetSampleTheyWavedInCaught() {
  sampleTheyWavedInCaught = false;
  for (const listener of theyListeners) listener();
}

export function buildWavesCaught(opts: {
  waves: readonly Wave[];
  /**
   * @deprecated Pending Ripples stay in Make a wave only. Waves caught is
   * mutual Waves (both agreed). Ignored when present — kept for call-site compat.
   */
  pendingOffers?: readonly Offer[];
}): WaveCaughtItem[] {
  const items: WaveCaughtItem[] = [];

  // Mutual Waves only — Chris: closing / viewing Ripples received must not
  // move them here; a Wave forms only when both agree.
  // Preserve caller order (AppState / Waves tab already newest-first). Do not
  // re-sort on takenAt — that pushed just-made Waves with old EXIF to the right.
  for (const wave of opts.waves) {
    items.push({
      kind: "mutual",
      id: wave.id,
      myPhotoId: wave.mine.photoId,
      theirPhotoId: wave.theirs.photoId,
      myUri: wave.mine.uri,
      theirUri: wave.theirs.uri,
      at: waveCreatedAt(wave) ?? waveTakenAtFallback(wave),
      waveId: wave.id,
    });
  }

  void opts.pendingOffers;
  return items;
}

export function waveCaughtLabel(kind: WaveCaughtKind): string {
  if (kind === "they_waved") return "They waved";
  return "Mutual";
}

/** UI_SHOTS / Playwright: arm they-waved into Waves caught on demand. */
export function installWaveCaughtDemoHooks() {
  if (typeof globalThis === "undefined") return;
  const g = globalThis as {
    __armTheyWaved?: () => void;
    __resetWaveCaughtDemo?: () => void;
  };
  g.__armTheyWaved = () => armSampleTheyWavedInCaught(true);
  g.__resetWaveCaughtDemo = () => {
    resetSampleTheyWavedInCaught();
  };
}
