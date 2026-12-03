/**
 * Pure helpers for the in-app update banner (no native modules).
 */

export const UPDATE_BANNER_DEFAULT_MESSAGE =
  "A new version of SameWave is ready";

export const PLAY_STORE_PACKAGE = "echo.samewaveripple.app";
export const PLAY_STORE_MARKET_URL = `market://details?id=${PLAY_STORE_PACKAGE}`;
export const PLAY_STORE_HTTPS_URL = `https://play.google.com/store/apps/details?id=${PLAY_STORE_PACKAGE}`;

export type AndroidUpdateConfig = {
  latestVersionCode: number;
  latestVersionName?: string;
  updateMessage?: string;
  playStoreUrl?: string;
};

export function parseAndroidUpdateConfig(body: unknown): AndroidUpdateConfig | null {
  if (!body || typeof body !== "object") return null;
  const android = (body as { android?: unknown }).android;
  if (!android || typeof android !== "object") return null;
  const a = android as Record<string, unknown>;
  const code = a.latestVersionCode;
  let latestVersionCode: number | null = null;
  if (typeof code === "number" && Number.isFinite(code) && code > 0) {
    latestVersionCode = Math.round(code);
  } else if (typeof code === "string") {
    const n = Number(code.trim());
    if (Number.isFinite(n) && n > 0) latestVersionCode = Math.round(n);
  }
  if (latestVersionCode == null) return null;
  const latestVersionName =
    typeof a.latestVersionName === "string" && a.latestVersionName.trim()
      ? a.latestVersionName.trim()
      : undefined;
  const updateMessage =
    typeof a.updateMessage === "string" && a.updateMessage.trim()
      ? a.updateMessage.trim()
      : undefined;
  const playStoreUrl =
    typeof a.playStoreUrl === "string" && a.playStoreUrl.trim()
      ? a.playStoreUrl.trim()
      : undefined;
  return {
    latestVersionCode,
    ...(latestVersionName ? { latestVersionName } : {}),
    ...(updateMessage ? { updateMessage } : {}),
    ...(playStoreUrl ? { playStoreUrl } : {}),
  };
}

export function shouldShowUpdateBanner(input: {
  currentVersionCode: number | null;
  latestVersionCode: number | null;
  dismissedForVersionCode: number | null;
}): boolean {
  if (input.currentVersionCode == null || input.latestVersionCode == null) {
    return false;
  }
  if (input.currentVersionCode >= input.latestVersionCode) return false;
  if (
    input.dismissedForVersionCode != null &&
    input.dismissedForVersionCode >= input.latestVersionCode
  ) {
    return false;
  }
  return true;
}

export function updateBannerMessage(config: AndroidUpdateConfig | null): string {
  return config?.updateMessage?.trim() || UPDATE_BANNER_DEFAULT_MESSAGE;
}

export function parsePositiveVersionCode(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) {
    return Math.round(value);
  }
  if (typeof value === "string" && value.trim()) {
    const n = Number(value.trim());
    if (Number.isFinite(n) && n > 0) return Math.round(n);
  }
  return null;
}
