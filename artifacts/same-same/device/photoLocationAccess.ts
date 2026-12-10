import * as Location from "expo-location";
import * as MediaLibrary from "expo-media-library/legacy";
import { Linking, Platform } from "react-native";

import { photoLocationAccountAllowed } from "@/core/photoLocationPermission";
import { readPhotoLocationPermissionSnapshot } from "@/device/photoLocationStatus";

/** True when at least one missing permission can still show the system prompt. */
export async function readCanRequestPhotoLocationAccess(): Promise<boolean> {
  if (Platform.OS === "web") return false;
  try {
    const foreground = await Location.getForegroundPermissionsAsync();
    if (!foreground.granted && foreground.canAskAgain) return true;
    if (Platform.OS === "android") {
      const media = await MediaLibrary.getPermissionsAsync(false, []);
      if (!media.granted && media.canAskAgain) return true;
    }
  } catch {
    return false;
  }
  return false;
}

/**
 * Re-request askable photo-location permissions, otherwise open app settings.
 * Never throws — gallery upload continues either way.
 */
export async function fixPhotoLocationAccess(): Promise<void> {
  if (Platform.OS === "web") return;
  try {
    const snapshot = await readPhotoLocationPermissionSnapshot();
    if (photoLocationAccountAllowed(snapshot)) return;

    const foreground = await Location.getForegroundPermissionsAsync();
    if (!foreground.granted && foreground.canAskAgain) {
      await Location.requestForegroundPermissionsAsync();
    }

    if (Platform.OS === "android") {
      const media = await MediaLibrary.getPermissionsAsync(false, []);
      if (!media.granted && media.canAskAgain) {
        await MediaLibrary.requestPermissionsAsync(false, []);
      }
    }

    const after = await readPhotoLocationPermissionSnapshot();
    if (!photoLocationAccountAllowed(after)) {
      await Linking.openSettings().catch(() => undefined);
    }
  } catch {
    await Linking.openSettings().catch(() => undefined);
  }
}