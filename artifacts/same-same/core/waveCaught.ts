/**
 * Waves caught list kinds — either side pressed wave (client list only).
 * Does not change server Wave formation or push rules.
 */
import type { Offer, Wave } from "./types";
import { findWaveByPhotos } from "./waves";

export type WaveCaughtKind = "you_waved" | "they_waved" | "mutual";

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

/** Outbound "you waved" rows kept in-session (preview + live waiting). */
export type YouWavedRow = {
  id: string;
  myPhotoId: string;
  theirPhotoId: string;
  myUri: string | null;
  theirUri: string | null;
  createdAt: string;
};

const youWavedRows: YouWavedRow[] = [];
const youWavedListeners = new Set<() => void>();

function publishYouWaved() {
  for (const listener of youWavedListeners) listener();
}

export function listYouWaved(): readonly YouWavedRow[] {
  return youWavedRows;
}

export function subscribeYouWaved(listener: () => void): () => void {
  youWavedListeners.add(listener);
  return () => {
    youWavedListeners.delete(listener);
  };
}

export function recordYouWaved(row: Omit<YouWavedRow, "id" | "createdAt"> & { id?: string }) {
  const id = row.id ?? `you-waved-${row.myPhotoId}-${row.theirPhotoId}`;
  if (youWavedRows.some((r) => r.id === id)) return;
  youWavedRows.unshift({
    id,
    myPhotoId: row.myPhotoId,
    theirPhotoId: row.theirPhotoId,
    myUri: row.myUri,
    theirUri: row.theirUri,
    createdAt: new Date().toISOString(),
  });
  publishYouWaved();
}

export function clearYouWavedForPair(myPhotoId: string, theirPhotoId: string) {
  const before = youWavedRows.length;
  for (let i = youWavedRows.length - 1; i >= 0; i -= 1) {
    const row = youWavedRows[i]!;
    if (row.myPhotoId === myPhotoId && row.theirPhotoId === theirPhotoId) {
      youWavedRows.splice(i, 1);
    }
  }
  if (youWavedRows.length !== before) publishYouWaved();
}

/** Test helper. */
export function resetYouWaved() {
  youWavedRows.length = 0;
  publishYouWaved();
}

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
  youWaved: readonly YouWavedRow[];
}): WaveCaughtItem[] {
  const items: WaveCaughtItem[] = [];
  const covered = new Set<string>();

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

  for (const row of opts.youWaved) {
    if (findWaveByPhotos(opts.waves, row.myPhotoId, row.theirPhotoId)) continue;
    const key = `${row.myPhotoId}|${row.theirPhotoId}`;
    if (covered.has(key)) continue;
    covered.add(key);
    items.push({
      kind: "you_waved",
      id: row.id,
      myPhotoId: row.myPhotoId,
      theirPhotoId: row.theirPhotoId,
      myUri: row.myUri,
      theirUri: row.theirUri,
      at: row.createdAt,
    });
  }

  return items;
}

export function waveCaughtLabel(kind: WaveCaughtKind): string {
  if (kind === "you_waved") return "You waved";
  if (kind === "they_waved") return "They waved";
  return "Mutual";
}

/** UI_SHOTS / Playwright: arm they-waved / seed you-waved on demand. */
export function installWaveCaughtDemoHooks() {
  if (typeof globalThis === "undefined") return;
  const g = globalThis as {
    __armTheyWaved?: () => void;
    __seedYouWavedDemo?: () => void;
    __resetWaveCaughtDemo?: () => void;
  };
  g.__armTheyWaved = () => armSampleTheyWavedInCaught(true);
  g.__seedYouWavedDemo = () => {
    let myUri: string | null = null;
    let theirUri: string | null = null;
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const catalog = require("../assets/test-photos/catalog") as {
        getTestPhotoCandidates: () => { id: string; uri: string }[];
      };
      const cands = catalog.getTestPhotoCandidates();
      myUri = cands.find((c) => c.id === "test_sample_01")?.uri ?? null;
      theirUri = cands.find((c) => c.id === "test_sample_02")?.uri ?? null;
    } catch {
      /* ignore */
    }
    recordYouWaved({
      id: "you-waved-demo",
      myPhotoId: "test_sample_01",
      theirPhotoId: "test_sample_02",
      myUri,
      theirUri,
    });
  };
  g.__resetWaveCaughtDemo = () => {
    resetSampleTheyWavedInCaught();
    resetYouWaved();
  };
}
