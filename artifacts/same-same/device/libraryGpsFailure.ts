import type { CaptureLocationProblemAction } from "@/core/captureLocationMessages";
import { LIBRARY_GPS_REQUIRED_MESSAGE } from "@/core/captureCountry";
import { libraryGpsProblemAction } from "@/core/libraryGpsUx";
import { ensureAndroidGalleryGpsAccess } from "@/device/androidGalleryAccess";
import { locationServicesEnabled } from "@/device/location";

/** Re-prompt Android media-location when allowed, then return UI copy + action. */
export async function presentLibraryGpsFailure(): Promise<{
  message: string;
  action: CaptureLocationProblemAction;
}> {
  await ensureAndroidGalleryGpsAccess();
  const servicesOn = await locationServicesEnabled().catch(() => true);
  return {
    message: LIBRARY_GPS_REQUIRED_MESSAGE,
    action: libraryGpsProblemAction(servicesOn),
  };
}