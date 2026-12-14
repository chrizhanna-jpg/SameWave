/** Render log prefix (carried on x-device-id for image telemetry). */
export const UPLOAD_RIPPLE_DIAG_DEVICE_PREFIX = "[SW-UPLOAD-DIAG]";

export type UploadRippleDiagStep =
  | "validation"
  | "encodeForUpload"
  | "countryHere"
  | "countryAt"
  | "requireGpsCaptureCountry"
  | "keepRipplePhoto"
  | "backend.sendRipple";

function oneLine(value: string, max: number): string {
  return value.replace(/\s+/g, " ").trim().slice(0, max);
}

export function formatUploadRippleDiagDeviceId(options: {
  step: UploadRippleDiagStep;
  pass: boolean;
  error?: unknown;
}): string {
  const err = options.error;
  const name =
    err && typeof err === "object" && "name" in err && typeof (err as { name: unknown }).name === "string"
      ? (err as { name: string }).name
      : err
        ? "Error"
        : "";
  const message =
    err && typeof err === "object" && "message" in err && typeof (err as { message: unknown }).message === "string"
      ? (err as { message: string }).message
      : err
        ? String(err)
        : "";
  const stack =
    err && typeof err === "object" && "stack" in err && typeof (err as { stack: unknown }).stack === "string"
      ? (err as { stack: string }).stack
      : "";

  const parts = [
    UPLOAD_RIPPLE_DIAG_DEVICE_PREFIX,
    `step=${options.step}`,
    `pass=${options.pass ? 1 : 0}`,
  ];
  if (!options.pass) {
    if (name) parts.push(`err=${oneLine(name, 80)}`);
    if (message) parts.push(`msg=${oneLine(message, 240)}`);
    if (stack) parts.push(`stack=${oneLine(stack, 320)}`);
  }
  return oneLine(parts.join(" "), 900);
}