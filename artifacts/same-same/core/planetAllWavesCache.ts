/**
 * Planet All Waves cache + fetch resilience (Build 93).
 * Hydrate from AsyncStorage, keep a non-empty catalog on error, and never
 * treat a failed fetch as an empty global listing.
 */
import type { Wave } from "./types";

/** Bundle / Play closed-test regression marker — Build 93. */
export const BUILD_93_PLANET_ALL_WAVES_MARKER =
  "samewave-build-93-planet-all-waves-cache";

/** Account-scoped AsyncStorage name (`accountKey(accountId, PLANET_WAVES_STORAGE_NAME)`). */
export const PLANET_WAVES_STORAGE_NAME = "planetWaves";

export interface PlanetWavesSnapshot {
  planetWaves: Wave[];
  planetWavesKnown: boolean;
}

/** Hydrate All Waves from device storage before the network responds. */
export function hydratePlanetWavesFromStorage(
  saved: Wave[] | null | undefined,
): PlanetWavesSnapshot {
  if (Array.isArray(saved)) {
    return { planetWaves: saved, planetWavesKnown: true };
  }
  return { planetWaves: [], planetWavesKnown: false };
}

/** Successful `/echoes/planet-waves` listing, including a legitimate empty catalog. */
export function applyPlanetWavesFetchSuccess(remote: readonly Wave[]): PlanetWavesSnapshot {
  return { planetWaves: [...remote], planetWavesKnown: true };
}

/**
 * Failed / 401 / timeout listing. Keep any previous catalog. Never mark the
 * catalog known-empty because the request failed.
 */
export function applyPlanetWavesFetchFailure(
  previous: PlanetWavesSnapshot,
): PlanetWavesSnapshot {
  if (previous.planetWaves.length > 0) {
    return { planetWaves: previous.planetWaves, planetWavesKnown: true };
  }
  return {
    planetWaves: previous.planetWaves,
    planetWavesKnown: previous.planetWavesKnown,
  };
}

/**
 * All Waves map listing. Global `planetWaves` paint as soon as they exist —
 * never gated on My Waves (`mineWaves`) being non-empty.
 */
export function selectPlanetAllWaves(input: {
  planetWaves: readonly Wave[];
  planetWavesKnown: boolean;
  mineWaves: readonly Wave[];
}): Wave[] {
  if (input.planetWaves.length > 0) return [...input.planetWaves];
  if (input.planetWavesKnown) return [...input.planetWaves];
  return [...input.mineWaves];
}
