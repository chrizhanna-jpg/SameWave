/**
 * When a gallery pick has no EXIF GPS, choose GpsAccessModal (fixable access)
 * vs LibraryPhotoNoGpsModal (metadata genuinely missing).
 */
import {
  photoLocationPermissionBlocksGps,
  type PhotoLocationPermissionSnapshot,
} from "@/core/photoLocationPermission";

export type LibraryGpsPickModalKind = "gps_access" | "no_exif_gps";

export const LIBRARY_PHOTO_NO_GPS_HEADLINE =
  "This photo doesn't have location saved in it";

export const LIBRARY_PHOTO_NO_GPS_BODY =
  "Screenshots, downloads, and pictures taken with camera location off won't work. Keep GPS on when you take photos so future pictures include where they were taken.";

export const LIBRARY_PHOTO_NO_GPS_CHOOSE_ANOTHER = "Choose another photo";
export const LIBRARY_PHOTO_NO_GPS_TAKE_PHOTO = "Take a photo instead";

/** Pure gate after permissions have been refreshed — no live GPS fallback for library. */
export function libraryGpsPickModalKind(input: {
  servicesOn: boolean;
  permission: PhotoLocationPermissionSnapshot;
}): LibraryGpsPickModalKind {
  if (!input.servicesOn) return "gps_access";
  if (photoLocationPermissionBlocksGps(input.permission)) return "gps_access";
  return "no_exif_gps";
}