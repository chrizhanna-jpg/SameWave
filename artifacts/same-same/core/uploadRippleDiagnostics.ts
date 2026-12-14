import { apiOrigin } from "@/config/env";

import {
  formatUploadRippleDiagDeviceId,
  type UploadRippleDiagStep,
} from "@/core/uploadRippleDiagnosticsFormat";

export {
  UPLOAD_RIPPLE_DIAG_DEVICE_PREFIX,
  formatUploadRippleDiagDeviceId,
  type UploadRippleDiagStep,
} from "@/core/uploadRippleDiagnosticsFormat";

const STEP_INDEX: Record<UploadRippleDiagStep, number> = {
  validation: 1,
  encodeForUpload: 2,
  countryHere: 3,
  countryAt: 3,
  requireGpsCaptureCountry: 4,
  keepRipplePhoto: 5,
  "backend.sendRipple": 6,
};

/**
 * Best-effort step report for sendRipple. Uses POST /api/telemetry/image-summary;
 * the API logs req.header("x-device-id") as `device` on Render (msg "image telemetry summary").
 */
export async function reportUploadRippleStep(options: {
  step: UploadRippleDiagStep;
  pass: boolean;
  error?: unknown;
}): Promise<void> {
  const hit = STEP_INDEX[options.step];
  const miss = options.pass ? 0 : 1;
  const device = formatUploadRippleDiagDeviceId(options);
  try {
    await fetch(`${apiOrigin()}/api/telemetry/image-summary`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        "x-device-id": device,
      },
      body: JSON.stringify({
        cacheHit: hit,
        cacheMiss: miss,
        at: new Date().toISOString(),
      }),
    });
  } catch {
    /* telemetry only */
  }
}