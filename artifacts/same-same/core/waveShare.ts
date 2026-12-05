/**
 * Wave share — Sky Discover card copy for a real mutual Wave.
 * Reuses Discover share privacy rules (city/country only; no names/GPS).
 */
import {
  buildDiscoverShareCopy,
  type DiscoverShareCopy,
} from "./discoverShare";
import type { Wave } from "./types";
import { waveKinship } from "./waveKinship";
import { waveSplashCountryName } from "./waveSplashCountry";

/** Preview / fixture Wave ids — never offered as share targets. */
export function isShareableWaveId(id: string | null | undefined): boolean {
  if (!id || typeof id !== "string") return false;
  const trimmed = id.trim();
  if (!trimmed) return false;
  // Inline prefixes: Metro stubs sampleIds when TEST_PHOTOS≠1.
  if (trimmed.startsWith("test_wave_") || trimmed.startsWith("test_sample_")) {
    return false;
  }
  return true;
}

export type WaveShareSideOverrides = {
  topic?: string | null;
  emotion?: string | null;
  countryLabel?: string | null;
  city?: string | null;
};

/**
 * Build Sky card copy from a Wave. Optional overrides fill topic/feeling when
 * Discover detail or the local Ripple ledger has richer labels.
 */
export function buildWaveShareCopy(
  wave: Wave,
  overrides?: {
    mine?: WaveShareSideOverrides;
    theirs?: WaveShareSideOverrides;
  },
): DiscoverShareCopy | null {
  if (!isShareableWaveId(wave.id)) return null;

  const kinship = waveKinship(
    { takenAt: wave.mine.takenAt, countryCode: wave.mine.countryCode },
    { takenAt: wave.theirs.takenAt, countryCode: wave.theirs.countryCode },
  );

  const mineCountry =
    overrides?.mine?.countryLabel?.trim() ||
    waveSplashCountryName(wave.mine.captureCountryCode ?? wave.mine.countryCode);
  const theirsCountry =
    overrides?.theirs?.countryLabel?.trim() ||
    waveSplashCountryName(wave.theirs.captureCountryCode ?? wave.theirs.countryCode);

  return buildDiscoverShareCopy({
    kinship,
    mine: {
      city: overrides?.mine?.city ?? null,
      countryCode: wave.mine.captureCountryCode ?? wave.mine.countryCode,
      countryLabel: mineCountry,
      topic: overrides?.mine?.topic ?? wave.mine.theme ?? null,
      emotion: overrides?.mine?.emotion ?? wave.mine.emotion ?? null,
    },
    theirs: {
      city: overrides?.theirs?.city ?? null,
      countryCode: wave.theirs.captureCountryCode ?? wave.theirs.countryCode,
      countryLabel: theirsCountry,
      topic: overrides?.theirs?.topic ?? wave.theirs.theme ?? null,
      emotion: overrides?.theirs?.emotion ?? wave.theirs.emotion ?? null,
    },
  });
}
