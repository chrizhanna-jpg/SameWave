/**
 * Capture a Discover share card and open the OS share sheet.
 * Uses react-native-view-shot + expo-sharing (both in Expo Go SDK 58).
 * Falls back to text-only Share when photos cannot be captured.
 */
import type { RefObject } from "react";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import { Platform, Share, type View } from "react-native";
import { captureRef } from "react-native-view-shot";

import {
  canShareDiscoverPhotos,
  discoverShareMessage,
  isShareCancelError,
  type DiscoverShareCopy,
} from "@/core/discoverShare";

async function cleanupShareFile(uri: string | null): Promise<void> {
  if (!uri || Platform.OS === "web") return;
  try {
    const path = uri.startsWith("file://") ? uri : `file://${uri}`;
    await FileSystem.deleteAsync(path, { idempotent: true });
  } catch {
    /* ignore */
  }
}

export async function shareDiscoverCard(input: {
  cardRef: RefObject<View | null>;
  copy: DiscoverShareCopy;
  mineUri: string | null;
  theirsUri: string | null;
}): Promise<"shared" | "cancelled" | "failed"> {
  const message = discoverShareMessage(input.copy);
  let imageUri: string | null = null;

  try {
    const wantImage =
      Platform.OS !== "web" &&
      canShareDiscoverPhotos(input.mineUri, input.theirsUri) &&
      input.cardRef.current;

    if (wantImage) {
      try {
        const captured = await captureRef(input.cardRef.current, {
          format: "jpg",
          quality: 0.92,
          result: "tmpfile",
        });
        imageUri = captured.startsWith("file://") ? captured : `file://${captured}`;
        // Prefer cache dir copy so we can delete after share.
        const cacheRoot = FileSystem.cacheDirectory;
        if (cacheRoot) {
          const dest = `${cacheRoot}discover-share-${Date.now()}.jpg`;
          await FileSystem.copyAsync({ from: imageUri, to: dest });
          await cleanupShareFile(imageUri);
          imageUri = dest;
        }
      } catch {
        imageUri = null;
      }
    }

    if (imageUri && (await Sharing.isAvailableAsync())) {
      await Sharing.shareAsync(imageUri, {
        mimeType: "image/jpeg",
        dialogTitle: "Share discovery",
        UTI: "public.jpeg",
      });
      return "shared";
    }

    const result = await Share.share({ message, title: "SameWave discovery" });
    if (
      result.action === Share.dismissedAction ||
      (typeof result.action === "string" && /dismiss/i.test(result.action))
    ) {
      return "cancelled";
    }
    return "shared";
  } catch (error) {
    if (isShareCancelError(error)) return "cancelled";
    return "failed";
  } finally {
    await cleanupShareFile(imageUri);
  }
}
