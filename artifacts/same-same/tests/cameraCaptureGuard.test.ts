import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  CAMERA_BLANK_CAPTURE_MAX_BYTES,
  CAMERA_READY_NEVER_FIRES_FALLBACK_MS,
  CAMERA_SHUTTER_WARMUP_AFTER_READY_MS,
  isCameraShutterEnabled,
  isSuspiciouslySmallCapture,
  shouldRetryBlankCapture,
} from "../core/cameraCaptureGuard";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

test("shutter stays off until warmup after onCameraReady", () => {
  const readyAt = 10_000;
  assert.equal(
    isCameraShutterEnabled({
      nowMs: readyAt + CAMERA_SHUTTER_WARMUP_AFTER_READY_MS - 1,
      cameraReadyAtMs: readyAt,
      fallbackReadyAtMs: null,
    }),
    false,
  );
  assert.equal(
    isCameraShutterEnabled({
      nowMs: readyAt + CAMERA_SHUTTER_WARMUP_AFTER_READY_MS,
      cameraReadyAtMs: readyAt,
      fallbackReadyAtMs: null,
    }),
    true,
  );
});

test("fallback path waits for never-fires timer, not the old 1.2s ready shortcut", () => {
  assert.ok(CAMERA_READY_NEVER_FIRES_FALLBACK_MS > 1_200);
  assert.equal(
    isCameraShutterEnabled({
      nowMs: 5_000,
      cameraReadyAtMs: null,
      fallbackReadyAtMs: null,
    }),
    false,
  );
  assert.equal(
    isCameraShutterEnabled({
      nowMs: 5_000,
      cameraReadyAtMs: null,
      fallbackReadyAtMs: 4_000,
    }),
    true,
  );
});

test("prod blank captures were ~11–12KB; normal 960w JPEGs are much larger", () => {
  assert.ok(isSuspiciouslySmallCapture(11_314));
  assert.ok(isSuspiciouslySmallCapture(11_600));
  assert.equal(isSuspiciouslySmallCapture(85_344), false);
  assert.equal(isSuspiciouslySmallCapture(CAMERA_BLANK_CAPTURE_MAX_BYTES), false);
});

test("blank capture retry allows one reshoot", () => {
  assert.equal(shouldRetryBlankCapture(1, 11_000), true);
  assert.equal(shouldRetryBlankCapture(2, 11_000), false);
  assert.equal(shouldRetryBlankCapture(1, 90_000), false);
});

test("capture screen wires guard constants and retry", () => {
  const capture = readFileSync(path.join(root, "app/capture.tsx"), "utf8");
  assert.match(capture, /cameraCaptureGuard/);
  assert.match(capture, /isCameraShutterEnabled/);
  assert.match(capture, /shouldRetryBlankCapture/);
  assert.match(capture, /CAMERA_READY_NEVER_FIRES_FALLBACK_MS/);
  assert.doesNotMatch(capture, /READY_FALLBACK_MS\s*=\s*1200/);
});