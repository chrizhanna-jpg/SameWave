/**
 * Android gallery permissions for GPS reads without downgrading "Allow all".
 * Re-requesting READ_MEDIA_* on every pick can reset full access to limited on API 34+.
 */
import * as Location from "expo-location";
import * as MediaLibrary from "expo-media-library/legacy";
import { Platform } from "react-native";

import { ensurePhotoLocationRationaleIfNeeded } from "@/device/photoLocationEducation";

const PHOTO_GRANULAR = ["photo"] as const;

type Privilege = "all" | "limited" | "none" | undefined;

function accessPrivileges(
  response: MediaLibrary.PermissionResponse,
): Privilege {
  return (response as MediaLibrary.PermissionResponse & { accessPrivileges?: Privilege })
    .accessPrivileges;
}

/** ACCESS_MEDIA_LOCATION only — no READ_MEDIA_IMAGES / limited-picker re-prompt. */
async function ensureMediaLocationOnly(): Promise<void> {
  try {
    const current = await MediaLibrary.getPermissionsAsync(false, []);
    if (current.granted) return;
    const mayProceed = await ensurePhotoLocationRationaleIfNeeded(current, true);
    if (!mayProceed) return;
    await MediaLibrary.requestPermissionsAsync(false, []);
  } catch {
    // Best-effort (Expo Go cannot declare photo READ_MEDIA in manifest).
  }
}

/**
 * Before gallery pick: keep existing full photo grant; request read + location only when needed.
 */
export async function ensureAndroidGalleryGpsAccess(): Promise<void> {
  if (Platform.OS !== "android") return;

  try {
    const current = await MediaLibrary.getPermissionsAsync(false, [...PHOTO_GRANULAR]);
    const privileges = accessPrivileges(current);

    if (current.granted && privileges === "all") {
      await ensureMediaLocationOnly();
      return;
    }

    if (current.granted && privileges === "limited") {
      await ensureMediaLocationOnly();
      return;
    }

    if (!current.granted) {
      const fg = await Location.getForegroundPermissionsAsync();
      const mayProceed = await ensurePhotoLocationRationaleIfNeeded(fg, true);
      if (!mayProceed) return;
      await MediaLibrary.requestPermissionsAsync(false, [...PHOTO_GRANULAR]);
      await ensureMediaLocationOnly();
    }
  } catch {
    await ensureMediaLocationOnly();
  }
}