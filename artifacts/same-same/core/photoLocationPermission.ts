/**
 * Photo location permissions — copy, Account row labels, and pure status rules.
 */

export const PHOTO_LOCATION_RATIONALE_TITLE = "Photo location";
export const PHOTO_LOCATION_RATIONALE_BODY =
  "SameWave uses your location to tag each photo with where in the world it was taken. It only stores the country, never your exact position.";

export const PHOTO_LOCATION_ACCOUNT_LABEL = "Photo location";
export const PHOTO_LOCATION_ALLOWED_LABEL = "Allowed";
export const PHOTO_LOCATION_NOT_ALLOWED_LABEL = "Not allowed";
export const PHOTO_LOCATION_FIX_LABEL = "Open settings";

export type PhotoLocationPlatform = "android" | "ios" | "web";

export type PhotoLocationPermissionSnapshot = {
  platform: PhotoLocationPlatform;
  /** Foreground / when-in-use location (expo-location). */
  foregroundGranted: boolean;
  /**
   * Android ACCESS_MEDIA_LOCATION via MediaLibrary (false, []).
   * Null on iOS / web where the Account row uses foreground only.
   */
  mediaLocationGranted: boolean | null;
};

/** Whether the Account screen should show the Photo location row. */
export function photoLocationAccountRowVisible(platform: PhotoLocationPlatform): boolean {
  return platform === "android" || platform === "ios";
}

/**
 * Android: both foreground location and media location must be granted.
 * iOS: foreground location only (no media-location permission surface).
 */
export function photoLocationAccountAllowed(
  snapshot: PhotoLocationPermissionSnapshot,
): boolean {
  if (snapshot.platform === "web") return false;
  if (!snapshot.foregroundGranted) return false;
  if (snapshot.platform === "ios") return true;
  return snapshot.mediaLocationGranted === true;
}

/** True when OS permissions block live GPS / library media location for uploads. */
export function photoLocationPermissionBlocksGps(
  snapshot: PhotoLocationPermissionSnapshot | null | undefined,
): boolean {
  if (!snapshot) return false;
  if (!photoLocationAccountRowVisible(snapshot.platform)) return false;
  return !photoLocationAccountAllowed(snapshot);
}

export function photoLocationAccountValueLabel(
  snapshot: PhotoLocationPermissionSnapshot,
): typeof PHOTO_LOCATION_ALLOWED_LABEL | typeof PHOTO_LOCATION_NOT_ALLOWED_LABEL {
  return photoLocationAccountAllowed(snapshot)
    ? PHOTO_LOCATION_ALLOWED_LABEL
    : PHOTO_LOCATION_NOT_ALLOWED_LABEL;
}

export type PermissionPromptPhase = "undetermined" | "denied" | "granted";

/** True when we may show the one-time in-app explanation before the OS sheet. */
export function shouldShowPhotoLocationRationale(args: {
  phase: PermissionPromptPhase;
  educate: boolean;
  rationaleAlreadyExplained: boolean;
}): boolean {
  if (!args.educate) return false;
  if (args.phase === "granted" || args.phase === "denied") return false;
  if (args.rationaleAlreadyExplained) return false;
  return args.phase === "undetermined";
}

export function permissionPhaseFromExpo(args: {
  granted: boolean;
  status?: string | null;
  canAskAgain?: boolean;
}): PermissionPromptPhase {
  if (args.granted) return "granted";
  const status = (args.status ?? "").toLowerCase();
  if (status === "undetermined") return "undetermined";
  if (status === "denied" && args.canAskAgain === false) return "denied";
  if (status === "denied") return "denied";
  return "denied";
}