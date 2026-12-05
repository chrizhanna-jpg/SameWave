import * as Location from "expo-location";
import * as MediaLibrary from "expo-media-library/legacy";
import { Platform } from "react-native";

import type { PhotoLocationPermissionSnapshot } from "@/core/photoLocationPermission";

export async function readPhotoLocationPermissionSnapshot(): Promise<PhotoLocationPermissionSnapshot> {
  if (Platform.OS === "web") {
    return {
      platform: "web",
      foregroundGranted: false,
      mediaLocationGranted: null,
    };
  }

  const foreground = await Location.getForegroundPermissionsAsync();

  if (Platform.OS === "ios") {
    return {
      platform: "ios",
      foregroundGranted: foreground.granted,
      mediaLocationGranted: null,
    };
  }

  let mediaLocationGranted = false;
  try {
    const media = await MediaLibrary.getPermissionsAsync(false, []);
    mediaLocationGranted = media.granted;
  } catch {
    mediaLocationGranted = false;
  }

  return {
    platform: "android",
    foregroundGranted: foreground.granted,
    mediaLocationGranted,
  };
}