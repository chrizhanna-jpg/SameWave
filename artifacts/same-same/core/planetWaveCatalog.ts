import type { Wave } from "./types";

/** In-memory index of the latest Planet "All waves" listing for Wave detail opens. */
let byId = new Map<string, Wave>();

export function replacePlanetWaveCatalog(waves: readonly Wave[]): void {
  byId = new Map(waves.map((wave) => [wave.id, wave]));
}

export function lookupPlanetWave(waveId: string): Wave | undefined {
  return byId.get(waveId);
}

export function clearPlanetWaveCatalog(): void {
  byId = new Map();
}