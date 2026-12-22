import { libraryGpsPickModalKind, type LibraryGpsPickModalKind } from "@/core/libraryGpsPickModal";
import { ensureAndroidGalleryGpsAccess } from "@/device/androidGalleryAccess";
import { locationServicesEnabled } from "@/device/location";
import { readPhotoLocationPermissionSnapshot } from "@/device/photoLocationStatus";

/** Android media-location re-prompt, then decide which modal to show. */
export async function resolveLibraryGpsPickModalKind(): Promise<LibraryGpsPickModalKind> {
  await ensureAndroidGalleryGpsAccess();
  const [servicesOn, permission] = await Promise.all([
    locationServicesEnabled().catch(() => true),
    readPhotoLocationPermissionSnapshot(),
  ]);
  return libraryGpsPickModalKind({ servicesOn, permission });
}