/**
 * Where a photo's capture country came from.
 * - gps: live device location at camera capture (`countryHere`)
 * - photo: gallery EXIF / picker coordinates (`countryAt`)
 * - fallback: legacy / approximate only — never for new uploads (GPS required)
 */
export type CaptureCountrySource = "gps" | "photo" | "fallback";

/**
 * Camera path / generic: live location denied or unavailable.
 */
export const PHOTO_GPS_REQUIRED_MESSAGE =
  "This photo needs a location. Use a photo taken with GPS, or allow location when you take a photo in SameWave.";

/**
 * Library path: EXIF GPS missing or Android-redacted (zeroed IFD).
 * Explains media-location permission and Camera "Save location".
 */
export const LIBRARY_GPS_REQUIRED_MESSAGE =
  "This photo has no usable location. On Android, allow SameWave access to photo location (media location), and make sure Camera → Save location was on when it was taken. Screenshots and shared copies often have no GPS.";

export class PhotoGpsRequiredError extends Error {
  constructor(message = PHOTO_GPS_REQUIRED_MESSAGE) {
    super(message);
    this.name = "PhotoGpsRequiredError";
  }
}

export function isPhotoGpsRequiredError(error: unknown): error is PhotoGpsRequiredError {
  return (
    error instanceof PhotoGpsRequiredError ||
    (error instanceof Error && error.name === "PhotoGpsRequiredError")
  );
}

export function isApproximateCountrySource(
  source: CaptureCountrySource | null | undefined,
): boolean {
  return source === "fallback";
}

/**
 * Resolve capture country + provenance (includes home-country fallback for
 * reading legacy data). New uploads must use `requireGpsCaptureCountry`.
 */
export function resolveCaptureCountry(input: {
  photoSource: "camera" | "library" | string;
  hasCoords: boolean;
  /** Country from GPS / EXIF reverse-geocode, when known. */
  locatedCountryCode: string | null;
  /** Profile home country. */
  homeCountryCode: string | null;
}): { captureCountryCode: string | null; captureCountrySource: CaptureCountrySource } {
  const located = input.locatedCountryCode;
  if (located) {
    const fromCamera = input.photoSource === "camera";
    const fromPhoto = input.hasCoords && input.photoSource !== "camera";
    return {
      captureCountryCode: located,
      captureCountrySource: fromCamera ? "gps" : fromPhoto ? "photo" : "gps",
    };
  }
  return {
    captureCountryCode: input.homeCountryCode,
    captureCountrySource: "fallback",
  };
}

/**
 * Upload gate: every photo must resolve a capture country from GPS or EXIF.
 * Never falls back to profile home country.
 */
export function requireGpsCaptureCountry(input: {
  photoSource: "camera" | "library" | string;
  hasCoords: boolean;
  locatedCountryCode: string | null;
}): { captureCountryCode: string; captureCountrySource: "gps" | "photo" } {
  if (!input.locatedCountryCode) {
    throw new PhotoGpsRequiredError();
  }
  const fromCamera = input.photoSource === "camera";
  const fromPhoto = input.hasCoords && input.photoSource !== "camera";
  return {
    captureCountryCode: input.locatedCountryCode,
    captureCountrySource: fromCamera ? "gps" : fromPhoto ? "photo" : "gps",
  };
}

/** Library / gallery pick without EXIF GPS (screenshots, stripped metadata). */
export function libraryMissingGps(coords: { latitude: number; longitude: number } | null): boolean {
  return coords == null;
}

/** Normalise a stored / wire value; unknown strings become null. */
export function parseCaptureCountrySource(
  value: unknown,
): CaptureCountrySource | null {
  if (value === "gps" || value === "photo" || value === "fallback") return value;
  return null;
}
