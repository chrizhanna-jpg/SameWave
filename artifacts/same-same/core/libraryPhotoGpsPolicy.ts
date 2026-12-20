/**
 * Core SameWave rule: gallery/library uploads use embedded photo GPS only.
 * Live device GPS is for in-app camera capture and Planet region — never library picks.
 * Documented in ../../docs/PHOTO_LOCATION_POLICY.md and RULES.md.
 */

/** Regression / bundle grep marker — do not remove without RULES.md approval. */
export const LIBRARY_PHOTO_GPS_POLICY_MARKER = "samewave-library-exif-gps-only";

export const LIBRARY_PHOTO_GPS_EXIF_ONLY_POLICY =
  "Gallery and library uploads must use GPS embedded in the photo file (EXIF metadata). Never substitute the phone's live GPS position for a library pick at selection, compose, or upload time.";