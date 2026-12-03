/**
 * In-app update banner — compare native versionCode to app-config
 * `android.latestVersionCode`. Server config is the source of truth.
 */
import * as Application from "expo-application";
import Constants from "expo-constants";
import { Linking, Platform } from "react-native";

import { apiOrigin, isExpoGo } from "@/config/env";
import {
  PLAY_STORE_HTTPS_URL,
  PLAY_STORE_MARKET_URL,
  UPDATE_BANNER_DEFAULT_MESSAGE,
  parseAndroidUpdateConfig,
  parsePositiveVersionCode,
  shouldShowUpdateBanner,
  updateBannerMessage,
  type AndroidUpdateConfig,
} from "@/core/updateBannerLogic";

export {
  PLAY_STORE_HTTPS_URL,
  PLAY_STORE_MARKET_URL,
  PLAY_STORE_PACKAGE,
  UPDATE_BANNER_DEFAULT_MESSAGE,
  parseAndroidUpdateConfig,
  shouldShowUpdateBanner,
  updateBannerMessage,
  type AndroidUpdateConfig,
} from "@/core/updateBannerLogic";

const FETCH_MS = 8000;

/** Session snooze: dismissed for this latestVersionCode until next cold launch. */
let dismissedForVersionCode: number | null = null;

export function resetUpdateBannerSnoozeForTests(): void {
  dismissedForVersionCode = null;
}

export function dismissUpdateBanner(latestVersionCode: number): void {
  dismissedForVersionCode = latestVersionCode;
}

export function peekDismissedUpdateVersionCode(): number | null {
  return dismissedForVersionCode;
}

/**
 * Keep in sync with `app.json` android.versionCode — used when native /
 * Constants are unavailable (web Metro, some Expo Go hosts).
 */
export const APP_ANDROID_VERSION_CODE = 57;

/**
 * Native Android versionCode via expo-application.
 * In Expo Go the host app's versionCode is Expo Go's — use the SameWave
 * manifest versionCode so closed-test previews can exercise the banner.
 */
export function currentNativeVersionCode(): number | null {
  if (Platform.OS === "android" && !isExpoGo()) {
    const fromNative = parsePositiveVersionCode(Application.nativeBuildVersion);
    if (fromNative != null) return fromNative;
  }
  const fromConfig = parsePositiveVersionCode(
    Constants.expoConfig?.android?.versionCode,
  );
  if (fromConfig != null) return fromConfig;
  const fromNativeBuild = parsePositiveVersionCode(Constants.nativeBuildVersion);
  if (fromNativeBuild != null) return fromNativeBuild;
  // Web / incomplete Constants — fall back to the shipped app versionCode.
  return APP_ANDROID_VERSION_CODE;
}

/**
 * Optional Expo Go / preview-only override so we can verify the banner
 * against a high latestVersionCode without writing prod. Server remains
 * source of truth when this env is unset.
 *
 * Read via a dynamic key so Metro does not rewrite to `expo/virtual/env`
 * (that snapshot can omit newly added EXPO_PUBLIC_* vars).
 */
function testLatestOverride(): number | null {
  if (!isExpoGo() && typeof __DEV__ !== "undefined" && !__DEV__) return null;
  const key = "EXPO_PUBLIC_" + "UPDATE_BANNER_TEST_LATEST";
  const raw =
    (typeof process !== "undefined" &&
      process.env &&
      (process.env as Record<string, string | undefined>)[key]) ||
    undefined;
  return parsePositiveVersionCode(raw);
}

export async function fetchAndroidUpdateConfig(): Promise<AndroidUpdateConfig | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_MS);
  try {
    const response = await fetch(`${apiOrigin()}/api/public/app-config`, {
      cache: "no-store",
      signal: controller.signal,
    });
    if (!response.ok) {
      const forced = testLatestOverride();
      return forced != null
        ? { latestVersionCode: forced, updateMessage: UPDATE_BANNER_DEFAULT_MESSAGE }
        : null;
    }
    const body = (await response.json()) as unknown;
    const parsed = parseAndroidUpdateConfig(body);
    const forced = testLatestOverride();
    if (forced != null) {
      return {
        ...(parsed ?? { latestVersionCode: forced }),
        latestVersionCode: forced,
        updateMessage:
          parsed?.updateMessage ?? UPDATE_BANNER_DEFAULT_MESSAGE,
      };
    }
    return parsed;
  } catch {
    const forced = testLatestOverride();
    return forced != null
      ? { latestVersionCode: forced, updateMessage: UPDATE_BANNER_DEFAULT_MESSAGE }
      : null;
  } finally {
    clearTimeout(timer);
  }
}

export async function openPlayStoreListing(
  playStoreUrl?: string,
): Promise<void> {
  const https = playStoreUrl?.trim() || PLAY_STORE_HTTPS_URL;
  try {
    const canMarket = await Linking.canOpenURL(PLAY_STORE_MARKET_URL);
    if (canMarket) {
      await Linking.openURL(PLAY_STORE_MARKET_URL);
      return;
    }
  } catch {
    // fall through to https
  }
  await Linking.openURL(https).catch(() => undefined);
}

// Re-export for callers that only need the decision helper alongside snooze.
export { shouldShowUpdateBanner as decideUpdateBannerVisible };
