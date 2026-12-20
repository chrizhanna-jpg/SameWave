/**
 * Front-and-center GPS access modal — copy and which actions to show.
 * Gallery uploads never use live phone location; modal still helps fix access.
 */

export const GPS_ACCESS_MODAL_HEADLINE =
  "Please make sure your phone's GPS is turned on and SameWave has permission to use GPS.";

export const GPS_ACCESS_MODAL_PRIVACY =
  "Only your country is shown — never your exact location.";

export const GPS_ACCESS_MODAL_LIBRARY_EXTRA =
  "This photo has no location saved in the file. Pick a picture taken with GPS, or take a new one with the camera.";

export type GpsAccessModalVariant = "library" | "upload";

export type GpsAccessButton =
  | "allow_foreground"
  | "turn_on_device_gps"
  | "open_app_permissions";

export type GpsAccessSnapshot = {
  servicesOn: boolean;
  foregroundGranted: boolean;
  canAskForeground: boolean;
};

export const GPS_ACCESS_BUTTON_LABEL: Record<GpsAccessButton, string> = {
  allow_foreground: "Allow GPS permission",
  turn_on_device_gps: "Turn on phone GPS",
  open_app_permissions: "Open app permissions",
};

/**
 * Decide which low-friction actions to show. Library picks always offer both
 * device GPS and app permissions so new users are not stuck on one screen.
 */
export function gpsAccessModalButtons(
  snapshot: GpsAccessSnapshot,
  variant: GpsAccessModalVariant,
): GpsAccessButton[] {
  const buttons: GpsAccessButton[] = [];
  const library = variant === "library";

  if (!snapshot.foregroundGranted && snapshot.canAskForeground) {
    buttons.push("allow_foreground");
  }

  if (!snapshot.servicesOn || library) {
    buttons.push("turn_on_device_gps");
  }

  if (!snapshot.foregroundGranted && !snapshot.canAskForeground) {
    buttons.push("open_app_permissions");
  } else if (library) {
    buttons.push("open_app_permissions");
  }

  return [...new Set(buttons)];
}

/** After returning from Settings, close when phone GPS and foreground permission are on. */
export function gpsAccessModalReadyToDismiss(snapshot: GpsAccessSnapshot): boolean {
  return snapshot.servicesOn && snapshot.foregroundGranted;
}