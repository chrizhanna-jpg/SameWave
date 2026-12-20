import * as Location from "expo-location";
import { Platform } from "react-native";

import type { GpsAccessSnapshot } from "@/core/gpsAccessModal";
import { locationServicesEnabled } from "@/device/location";

export async function readGpsAccessSnapshot(): Promise<GpsAccessSnapshot> {
  if (Platform.OS === "web") {
    return {
      servicesOn: false,
      foregroundGranted: false,
      canAskForeground: false,
    };
  }
  const servicesOn = await locationServicesEnabled().catch(() => true);
  try {
    const permission = await Location.getForegroundPermissionsAsync();
    return {
      servicesOn,
      foregroundGranted: permission.granted,
      canAskForeground: permission.canAskAgain !== false,
    };
  } catch {
    return {
      servicesOn,
      foregroundGranted: false,
      canAskForeground: false,
    };
  }
}