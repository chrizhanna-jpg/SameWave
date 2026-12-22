/**
 * Library / gallery GPS failure UX — short copy + always an actionable button.
 * Gallery uploads must use GPS embedded in the photo (never live phone location).
 */
import type { CaptureLocationProblemAction } from "@/core/captureLocationMessages";
import { LIBRARY_GPS_REQUIRED_MESSAGE } from "@/core/captureCountry";

/** Bundle / Play closed-test regression marker — Build 78 (retained for diff checks). */
export const BUILD_78_SHIP_MARKER = "samewave-build-78-gps-settings-s25-home";

/** Bundle / Play closed-test regression marker — Build 79. */
export const BUILD_79_SHIP_MARKER = "samewave-build-79-gps-access-modal";

/** Bundle / Play closed-test regression marker — Build 80. */
export const BUILD_80_SHIP_MARKER = "samewave-build-80-no-gps-gallery-modal";

export { LIBRARY_PHOTO_GPS_POLICY_MARKER } from "@/core/libraryPhotoGpsPolicy";

export { LIBRARY_GPS_REQUIRED_MESSAGE as libraryGpsRequiredMessage };

/**
 * When a library pick has no embedded GPS, always offer Settings (or system
 * Location when device services are off). Never a text-only dead end.
 */
export function libraryGpsProblemAction(locationServicesEnabled: boolean): CaptureLocationProblemAction {
  if (!locationServicesEnabled) return "open_location_settings";
  return "open_app_settings";
}