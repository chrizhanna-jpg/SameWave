/**
 * Client-only sample / preview Waves must not stick on the keepsake map when
 * EXPO_PUBLIC_TEST_PHOTOS is off. Real `/echoes/mine` Waves are never stripped.
 */
import {
  isSamplePhotoId,
  isSampleWaveId,
  SAMPLE_WAVE_ID_PREFIX,
} from "../assets/test-photos/sampleIds";
import type { Wave } from "./types";
import { wavePhotoPairKey } from "./waves";

/** Map-only demo arcs that never come from the API. */
const PREVIEW_MAP_WAVE_PREFIXES = ["preview-demo-", "preview-global-"] as const;

type WaveLike = {
  id: string;
  mine?: { photoId?: string | null };
  theirs?: { photoId?: string | null };
};

/** True for test_wave_* and preview-demo / preview-global map fixtures. */
export function isPreviewOnlyWaveId(id: string): boolean {
  const trimmed = String(id ?? "").trim();
  if (!trimmed) return false;
  if (isSampleWaveId(trimmed)) return true;
  return PREVIEW_MAP_WAVE_PREFIXES.some((p) => trimmed.startsWith(p));
}

function isPreviewMapPhotoId(photoId: string): boolean {
  return PREVIEW_MAP_WAVE_PREFIXES.some((p) => photoId.startsWith(p));
}

/**
 * Preview-only Wave: fixture id, or either photo is a bundled test_sample_* /
 * preview-demo / preview-global id. Catches sticky local Waves that kept a
 * UUID but still point at sample photos after TEST_PHOTOS was turned off.
 */
export function isPreviewOnlyWave(wave: WaveLike): boolean {
  if (isPreviewOnlyWaveId(wave.id)) return true;
  const mine = String(wave.mine?.photoId ?? "").trim();
  const theirs = String(wave.theirs?.photoId ?? "").trim();
  if (mine && (isSamplePhotoId(mine) || isPreviewMapPhotoId(mine))) return true;
  if (theirs && (isSamplePhotoId(theirs) || isPreviewMapPhotoId(theirs))) return true;
  return false;
}

/**
 * Drop preview-only Waves when samples are off. When samples are on, keep all.
 * Real server Wave ids (UUIDs, etc.) always pass through unless they still
 * reference sample / preview photo ids.
 */
export function stripPreviewOnlyWaves<T extends WaveLike>(
  waves: readonly T[],
  testPhotosOn: boolean,
): T[] {
  if (testPhotosOn) return [...waves];
  return waves.filter((w) => !isPreviewOnlyWave(w));
}

/** Drop preview-only ids from a protect / seen list. */
export function stripPreviewOnlyIds(
  ids: readonly string[],
  testPhotosOn: boolean,
): string[] {
  if (testPhotosOn) return [...ids];
  return ids.filter((id) => !isPreviewOnlyWaveId(id));
}

/**
 * Prune rememberedAt stamps for preview-only Wave ids when samples are off.
 * Leaves real Wave stamps untouched.
 */
export function stripPreviewOnlyRememberedAt(
  rememberedAt: ReadonlyMap<string, number>,
  testPhotosOn: boolean,
): Map<string, number> {
  if (testPhotosOn) return new Map(rememberedAt);
  const next = new Map<string, number>();
  for (const [id, at] of rememberedAt) {
    if (!isPreviewOnlyWaveId(id)) next.set(id, at);
  }
  return next;
}

/**
 * Drop pair keys that belong only to preview-only Waves still in `waves`.
 * Real Wave pairs stay. When samples are on, returns a copy of the input set.
 */
export function stripPreviewOnlyPairKeys(
  pairKeys: ReadonlySet<string>,
  waves: readonly Wave[],
  testPhotosOn: boolean,
): Set<string> {
  if (testPhotosOn) return new Set(pairKeys);
  const samplePairKeys = new Set<string>();
  for (const wave of waves) {
    if (isPreviewOnlyWave(wave)) {
      samplePairKeys.add(wavePhotoPairKey(wave));
    }
  }
  const next = new Set<string>();
  for (const key of pairKeys) {
    if (!samplePairKeys.has(key)) next.add(key);
  }
  return next;
}

/** Re-export prefix for tests / callers that assert the strip rule. */
export { SAMPLE_WAVE_ID_PREFIX };
