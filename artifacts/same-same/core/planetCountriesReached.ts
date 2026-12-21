import type { Wave } from "@/core/types";
import { COUNTRIES, normalizeCountryCode } from "@/data/countries";

const COUNTRY_CODES = new Set(COUNTRIES.map((c) => c.code));

/** Bundle / Play closed-test regression marker — Build 83 Planet country count. */
export const PLANET_COUNTRY_BOTH_ENDS_MARKER =
  "samewave-build-83-planet-country-both-ends";

/**
 * Distinct countries on any Wave endpoint (mine + theirs), matching WorldMap arcs.
 * Viewer-independent: same All-waves list yields the same count even when API
 * flips mine/theirs per account.
 */
export function countriesReachedFromWaves(waves: Wave[]): number {
  const codes = new Set<string>();
  for (const wave of waves) {
    for (const side of [wave.mine, wave.theirs]) {
      const code = normalizeCountryCode(side.countryCode);
      if (code && COUNTRY_CODES.has(code)) codes.add(code);
    }
  }
  return codes.size;
}