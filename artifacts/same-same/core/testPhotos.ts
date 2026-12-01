import type { Candidate, Wave } from "./types";

/**
 * Build-time gate. Expo inlines `EXPO_PUBLIC_*` at bundle time.
 * When the flag is not exactly `"1"`, the require of the asset catalog is
 * unreachable and Metro omits the JPEG modules from the export.
 *
 * Expo Go preview (`EXPO_PUBLIC_TEST_PHOTOS=1`) always uses sample photos —
 * the old AsyncStorage key `samewave.testPhotos.enabled` is ignored so a
 * prior Off cannot empty Match / Ripples received. Production / AAB builds
 * leave the env unset and never load samples.
 */
export function testPhotosBuildEnabled(): boolean {
  return process.env.EXPO_PUBLIC_TEST_PHOTOS === "1";
}

/** Candidates from bundled test JPEGs — empty array when the build flag is off. */
export function loadTestPhotoCandidates(): Candidate[] {
  if (process.env.EXPO_PUBLIC_TEST_PHOTOS !== "1") {
    return [];
  }
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const catalog = require("../assets/test-photos/catalog") as {
    getTestPhotoCandidates: () => Candidate[];
  };
  return catalog.getTestPhotoCandidates();
}

/** Synthetic Waves for the keepsake map — empty when the build flag is off. */
export function loadSampleWaves(): Wave[] {
  if (process.env.EXPO_PUBLIC_TEST_PHOTOS !== "1") {
    return [];
  }
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const catalog = require("../assets/test-photos/catalog") as {
    getSampleWaves: () => Wave[];
  };
  return catalog.getSampleWaves();
}

/**
 * Topic-matched samples first, then the rest — never an empty deck when any
 * samples exist. Pure helper so unit tests never pull React Native via the
 * asset catalog.
 */
export function preferTopicSamples<T extends { theme?: string | null }>(
  all: readonly T[],
  preferTopic?: string | null,
): T[] {
  const topic = preferTopic?.trim() || null;
  if (!topic) return [...all];
  const matched = all.filter((c) => c.theme === topic);
  const rest = all.filter((c) => c.theme !== topic);
  // Always keep every sample; topic matches lead so Coffee opens on coffee.
  return matched.length > 0 ? [...matched, ...rest] : [...all];
}

/** Fisher–Yates. Optional `random` keeps unit tests deterministic. */
export function shuffleList<T>(
  items: readonly T[],
  random: () => number = Math.random,
): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    const a = out[i]!;
    out[i] = out[j]!;
    out[j] = a;
  }
  return out;
}

/**
 * Preview Match deck order: used samples stay out until the rest are used;
 * on full recycle, shuffle and never lead with the just-shown photo.
 */
export function orderSamplePool<T extends { id: string }>(
  pool: readonly T[],
  opts?: {
    avoidId?: string | null;
    shuffle?: boolean;
    random?: () => number;
  },
): T[] {
  let out = opts?.shuffle
    ? shuffleList(pool, opts.random ?? Math.random)
    : [...pool];
  const avoid = opts?.avoidId?.trim() || null;
  if (avoid && out.length > 1 && out[0]?.id === avoid) {
    const swapAt = out.findIndex((row) => row.id !== avoid);
    if (swapAt > 0) {
      const head = out[0]!;
      out[0] = out[swapAt]!;
      out[swapAt] = head;
    }
  }
  return out;
}

/**
 * Merge live ranked candidates with optional local test samples.
 * Samples append when the preview build includes them (`EXPO_PUBLIC_TEST_PHOTOS=1`)
 * and the caller asks for them (preview always does). Topic-matched samples lead.
 * Used ids drop until every other fixture is used; a full recycle shuffles and
 * skips repeating `avoidPhotoId` as the next card (preview only).
 */
export function withOptionalTestPhotos(
  live: readonly Candidate[],
  opts: {
    useSamplePhotos: boolean;
    excludeIds?: readonly string[];
    preferTopic?: string | null;
    /** Last shown sample id — never the next lead after a recycle. */
    avoidPhotoId?: string | null;
    /** Injected RNG for tests. */
    random?: () => number;
  },
): Candidate[] {
  if (!testPhotosBuildEnabled() || !opts.useSamplePhotos) {
    return [...live];
  }
  const excluded = new Set(opts.excludeIds ?? []);
  const catalog = loadTestPhotoCandidates().filter((c) => Boolean(c.uri));
  const unused = catalog.filter((c) => !excluded.has(c.id));
  // Preview: if every sample was already seen/matched, recycle the full set
  // so Match never runs out of on-device fixtures (never hits Neon).
  const recycling = unused.length === 0 && catalog.length > 0;
  const pool = recycling ? catalog : unused;
  const topicOrdered = preferTopicSamples(pool, opts.preferTopic);
  const samples = orderSamplePool(topicOrdered, {
    avoidId: opts.avoidPhotoId,
    shuffle: recycling,
    random: opts.random,
  });
  const liveIds = new Set(live.map((c) => c.id));
  return [...samples.filter((c) => !liveIds.has(c.id)), ...live];
}

/**
 * Preview Waves caught starts empty — sample Waves appear only after a local
 * match-back (`previewWaveAfterAccept` → AppState) or an on-demand tool that
 * writes into `live`. `loadSampleWaves()` remains for wave/[id] lookup and
 * screenshot harnesses; it is no longer auto-appended here.
 */
export function withOptionalSampleWaves(
  live: readonly Wave[],
  opts: { useSamplePhotos: boolean },
): Wave[] {
  void opts;
  if (!testPhotosBuildEnabled()) {
    return [...live];
  }
  return [...live];
}

/** Listeners kept so Match / TabBar still refresh if something calls write. */
const toggleListeners = new Set<(on: boolean) => void>();

/**
 * Preview: always on (ignores AsyncStorage). Production build flag off → false.
 * Never returns null in a TEST_PHOTOS preview so Match does not wait on storage.
 */
export function peekSamplePhotosToggle(): boolean | null {
  if (!testPhotosBuildEnabled()) return false;
  return true;
}

export function subscribeSamplePhotosToggle(listener: (on: boolean) => void): () => void {
  toggleListeners.add(listener);
  return () => {
    toggleListeners.delete(listener);
  };
}

function publishToggle(on: boolean): void {
  for (const listener of toggleListeners) listener(on);
}

/** Preview always enabled; does not read `samewave.testPhotos.enabled`. */
export async function readSamplePhotosToggle(): Promise<boolean> {
  if (!testPhotosBuildEnabled()) return false;
  return true;
}

/**
 * Preview forces samples on — writes are ignored (including a prior Off in
 * AsyncStorage). Production no-ops because the build flag is off.
 */
export async function writeSamplePhotosToggle(_on: boolean): Promise<void> {
  if (!testPhotosBuildEnabled()) return;
  void _on;
  publishToggle(true);
}
