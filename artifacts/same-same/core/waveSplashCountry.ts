/**
 * Wave-match splash country labels (Chris, 28 Nov): full names from
 * `photos.captureCountryCode` only — never ISO codes, never home country.
 * Missing capture → null (hide / show nothing for that side; no fallback).
 */
import { nameFor, normalizeCountryCode } from "../data/countries";

/** Full country name for splash, or null when capture is missing/unknown. */
export function waveSplashCountryName(
  captureCountryCode: string | null | undefined,
): string | null {
  const code = normalizeCountryCode(captureCountryCode);
  if (!code) return null;
  return nameFor(code);
}

export type WaveSplashCountryPair = {
  mine: string | null;
  theirs: string | null;
};

/** Labels for both sides of the splash (You on top → mine first). */
export function waveSplashCountryPair(input: {
  mineCaptureCountryCode: string | null | undefined;
  theirsCaptureCountryCode: string | null | undefined;
}): WaveSplashCountryPair {
  return {
    mine: waveSplashCountryName(input.mineCaptureCountryCode),
    theirs: waveSplashCountryName(input.theirsCaptureCountryCode),
  };
}
