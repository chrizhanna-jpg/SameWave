/**
 * Client-only sample / preview Waves must not stick on the keepsake map when
 * EXPO_PUBLIC_TEST_PHOTOS is off. Real `/echoes/mine` Waves are never stripped.
 *
 * Prefixes are inlined here on purpose: when TEST_PHOTOS is off, Metro resolves
 * `assets/test-photos/sampleIds` to `stub.disabled.js`, where `isSampleWaveId`
 * / `isSamplePhotoId` always return false and the prefix constants are "".
 * Importing those helpers made PR #83's strip a no-op in Expo Go preview.
 */
import type { Wave } from "./types";
import { wavePhotoPairKey } from "./waves";

/** Must match `SAMPLE_WAVE_ID_PREFIX` / map fixture ids — do not import sampleIds. */
export const SAMPLE_WAVE_ID_PREFIX = "test_wave_";
/** Must match `SAMPLE_PHOTO_ID_PREFIX` — do not import sampleIds (Metro stubs it). */
export const SAMPLE_PHOTO_ID_PREFIX = "test_sample_";

const PREVIEW_ONLY_WAVE_PREFIXES = [
  SAMPLE_WAVE_ID_PREFIX,
  "preview-demo-",
  "preview-global-",
  "demo_wave_",
] as const;

const PREVIEW_ONLY_PHOTO_PREFIXES = [
  SAMPLE_PHOTO_ID_PREFIX,
  "preview-demo-",
  "preview-global-",
  "demo_photo_",
] as const;

type WaveLike = {
  id: string;
  mine?: { photoId?: string | null };
  theirs?: { photoId?: string | null };
};

function startsWithAny(value: string, prefixes: readonly string[]): boolean {
  return prefixes.some((p) => value.startsWith(p));
}

/** True for test_wave_* and preview-demo / preview-global map fixtures. */
export function isPreviewOnlyWaveId(id: string): boolean {
  const trimmed = String(id ?? "").trim();
  if (!trimmed) return false;
  return startsWithAny(trimmed, PREVIEW_ONLY_WAVE_PREFIXES);
}

function isPreviewOnlyPhotoId(photoId: string): boolean {
  const trimmed = String(photoId ?? "").trim();
  if (!trimmed) return false;
  return startsWithAny(trimmed, PREVIEW_ONLY_PHOTO_PREFIXES);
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
  if (mine && isPreviewOnlyPhotoId(mine)) return true;
  if (theirs && isPreviewOnlyPhotoId(theirs)) return true;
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
