/**
 * Guards against expo-camera / CameraX returning a near-black first JPEG when the
 * shutter opens before the preview stream has real sensor data (Android fires
 * onCameraReady on CameraState.OPEN, not first decoded frame).
 */

/** Extra hold after native `onCameraReady` before enabling the shutter. */
export const CAMERA_SHUTTER_WARMUP_AFTER_READY_MS = 800;

/**
 * If `onCameraReady` never fires (some OEMs), allow capture only after this long.
 * Must exceed warmup so we do not open on the old 1.2s fallback alone.
 */
export const CAMERA_READY_NEVER_FIRES_FALLBACK_MS = 3200;

/** JPEGs smaller than this after in-app capture are almost always blank sensor frames. */
export const CAMERA_BLANK_CAPTURE_MAX_BYTES = 24_000;

/** Wait before one automatic reshoot when the first JPEG looks blank. */
export const CAMERA_BLANK_CAPTURE_RETRY_DELAY_MS = 600;

export const CAMERA_BLANK_CAPTURE_MAX_ATTEMPTS = 2;

export type CameraShutterGateInput = {
  nowMs: number;
  /** Native ready callback received. */
  cameraReadyAtMs: number | null;
  /** Long fallback timer fired (onCameraReady never came). */
  fallbackReadyAtMs: number | null;
};

/** True when the shutter may fire (warmup satisfied). */
export function isCameraShutterEnabled(input: CameraShutterGateInput): boolean {
  const { nowMs, cameraReadyAtMs, fallbackReadyAtMs } = input;
  if (cameraReadyAtMs != null) {
    return nowMs - cameraReadyAtMs >= CAMERA_SHUTTER_WARMUP_AFTER_READY_MS;
  }
  return fallbackReadyAtMs != null;
}

export function isSuspiciouslySmallCapture(fileSizeBytes: number | null | undefined): boolean {
  if (fileSizeBytes == null || !Number.isFinite(fileSizeBytes) || fileSizeBytes <= 0) {
    return false;
  }
  return fileSizeBytes < CAMERA_BLANK_CAPTURE_MAX_BYTES;
}

export function shouldRetryBlankCapture(attempt: number, fileSizeBytes: number | null): boolean {
  return (
    attempt < CAMERA_BLANK_CAPTURE_MAX_ATTEMPTS &&
    isSuspiciouslySmallCapture(fileSizeBytes)
  );
}