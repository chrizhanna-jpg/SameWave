/**
 * Waves caught list — only pairs where someone else waved on the current
 * user's ripple (client list only). Chris waving on someone else's ripple
 * does not appear here. Does not change server Wave formation or push.
 */
import type { Offer, Wave } from "./types";
import { findWaveByPhotos } from "./waves";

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
  pendingOffers: readonly Offer[];
}): WaveCaughtItem[] {
  const items: WaveCaughtItem[] = [];
  const covered = new Set<string>();

  // Mutual waves that formed after they waved on your ripple (and you matched back).
  for (const wave of opts.waves) {
    const key = `${wave.mine.photoId}|${wave.theirs.photoId}`;
    covered.add(key);
    covered.add(`${wave.theirs.photoId}|${wave.mine.photoId}`);
    items.push({
      kind: "mutual",
      id: wave.id,
      myPhotoId: wave.mine.photoId,
      theirPhotoId: wave.theirs.photoId,
      myUri: wave.mine.uri,
      theirUri: wave.theirs.uri,
      at: wave.formedAt ?? wave.mine.takenAt,
      waveId: wave.id,
    });
  }

  // Pending: they waved on your ripple; Offer a Wave / Pass still opens Match.
  for (const offer of opts.pendingOffers) {
    if (findWaveByPhotos(opts.waves, offer.myPhotoId, offer.theirPhotoId)) continue;
    const key = `${offer.myPhotoId}|${offer.theirPhotoId}`;
    if (covered.has(key)) continue;
    covered.add(key);
    items.push({
      kind: "they_waved",
      id: `they-${offer.id}`,
      myPhotoId: offer.myPhotoId,
      theirPhotoId: offer.theirPhotoId,
      myUri: offer.myUri ?? null,
      theirUri: offer.theirUri ?? null,
      at: offer.createdAt,
      offerId: offer.id,
    });
  }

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
