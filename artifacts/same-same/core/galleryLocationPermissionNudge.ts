/**
 * In-app nudge while choosing or uploading a gallery photo when OS photo-location
 * access is missing (Android media location + foreground; iOS foreground).
 */
import {
  photoLocationAccountAllowed,
  type PhotoLocationPermissionSnapshot,
  type PhotoLocationPlatform,
} from "@/core/photoLocationPermission";

export const GALLERY_LOCATION_PERMISSION_NUDGE_BODY =
  "Allow photo location access so SameWave can read where gallery pictures were taken. We only store the country, never your exact position.";

export const GALLERY_LOCATION_PERMISSION_NUDGE_ALLOW = "Allow location";
export const GALLERY_LOCATION_PERMISSION_NUDGE_SETTINGS = "Open settings";

/** True when the non-blocking banner may show during a library pick / upload beat. */
export function shouldShowGalleryLocationPermissionNudge(args: {
  platform: PhotoLocationPlatform;
  snapshot: PhotoLocationPermissionSnapshot | null;
  /** Ripple compose: picker open, library upload in flight, or library photo blocked on GPS. */
  libraryFlowActive: boolean;
}): boolean {
  if (args.platform === "web") return false;
  if (!args.libraryFlowActive) return false;
  if (!args.snapshot) return false;
  return !photoLocationAccountAllowed(args.snapshot);
}