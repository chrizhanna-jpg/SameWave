/**
 * Camera capture location errors — one friendly line (+ optional action) per case.
 * Photo GPS / EXIF remains the only location source for uploads.
 */

export const CAPTURE_LOCATION_PERMISSION_DENIED_MESSAGE =
  "SameWave needs your location to place this photo on the map. Tap Open Settings, then Permissions > Location > Allow while using the app.";

export const CAPTURE_LOCATION_SERVICES_OFF_MESSAGE =
  "Your phone's location is turned off. Turn on Location in your quick settings, then try again.";

/** Permission granted, services on, but no fix within the capture timeout. */
export const CAPTURE_LOCATION_NO_FIX_MESSAGE =
  "Couldn't read your location yet. Wait a moment for GPS, then try again.";

export type CaptureLocationFailureKind =
  | "permission_denied"
  | "location_services_off"
  | "no_fix";

export type CaptureLocationProblemAction =
  | "open_app_settings"
  | "open_location_settings"
  | null;

export function captureLocationFailureMessage(
  kind: CaptureLocationFailureKind,
): string {
  switch (kind) {
    case "permission_denied":
      return CAPTURE_LOCATION_PERMISSION_DENIED_MESSAGE;
    case "location_services_off":
      return CAPTURE_LOCATION_SERVICES_OFF_MESSAGE;
    case "no_fix":
      return CAPTURE_LOCATION_NO_FIX_MESSAGE;
    default:
      return CAPTURE_LOCATION_NO_FIX_MESSAGE;
  }
}

export function captureLocationFailureAction(
  kind: CaptureLocationFailureKind,
): CaptureLocationProblemAction {
  switch (kind) {
    case "permission_denied":
      return "open_app_settings";
    case "location_services_off":
      return "open_location_settings";
    default:
      return null;
  }
}