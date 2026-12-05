import {
  permissionPhaseFromExpo,
  shouldShowPhotoLocationRationale,
} from "@/core/photoLocationPermission";
import {
  finishPhotoLocationRationale,
  presentPhotoLocationRationale,
} from "@/device/photoLocationRationaleGate";
import {
  markPhotoLocationRationaleExplained,
  readPhotoLocationRationaleExplained,
} from "@/device/photoLocationRationalePrefs";

export type ExpoPermissionLike = {
  granted: boolean;
  status?: string;
  canAskAgain?: boolean;
};

/**
 * When `educate` is false (Map opening), never show rationale and never request.
 * When undetermined and educate, show the one-time sheet then caller requests OS permission.
 */
export async function ensurePhotoLocationRationaleIfNeeded(
  current: ExpoPermissionLike,
  educate: boolean,
): Promise<boolean> {
  const phase = permissionPhaseFromExpo(current);
  if (phase === "granted") return true;
  if (!educate) return false;
  if (phase === "denied") return false;

  const rationaleAlreadyExplained = await readPhotoLocationRationaleExplained();
  if (
    !shouldShowPhotoLocationRationale({
      phase,
      educate,
      rationaleAlreadyExplained,
    })
  ) {
    return true;
  }

  const continued = await presentPhotoLocationRationale();
  await markPhotoLocationRationaleExplained();
  return continued;
}

/** Dismisses the modal without Continue (host unmount safety). */
export function cancelPhotoLocationRationale(): void {
  finishPhotoLocationRationale(false);
}