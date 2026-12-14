import assert from "node:assert/strict";
import { test } from "node:test";

import {
  UPLOAD_RIPPLE_DIAG_DEVICE_PREFIX,
  formatUploadRippleDiagDeviceId,
} from "@/core/uploadRippleDiagnosticsFormat";

test("upload diag pass line includes step and pass=1", () => {
  const device = formatUploadRippleDiagDeviceId({
    step: "encodeForUpload",
    pass: true,
  });
  assert.ok(device.startsWith(UPLOAD_RIPPLE_DIAG_DEVICE_PREFIX));
  assert.match(device, /step=encodeForUpload/);
  assert.match(device, /pass=1/);
  assert.doesNotMatch(device, /err=/);
});

test("upload diag fail line includes error name, message, and stack slice", () => {
  const err = new Error("The photo could not be prepared");
  err.name = "ImageManipulatorError";
  err.stack = "ImageManipulatorError: The photo could not be prepared\n    at resize";
  const device = formatUploadRippleDiagDeviceId({
    step: "encodeForUpload",
    pass: false,
    error: err,
  });
  assert.match(device, /pass=0/);
  assert.match(device, /err=ImageManipulatorError/);
  assert.match(device, /msg=The photo could not be prepared/);
  assert.match(device, /stack=/);
});

test("upload diag device id stays within a single-line header budget", () => {
  const err = new Error("x".repeat(2000));
  const device = formatUploadRippleDiagDeviceId({
    step: "backend.sendRipple",
    pass: false,
    error: err,
  });
  assert.ok(device.length <= 900);
  assert.doesNotMatch(device, /\n/);
});