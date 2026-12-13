import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  CAPTURE_LOCATION_PERMISSION_DENIED_MESSAGE,
  CAPTURE_LOCATION_SERVICES_OFF_MESSAGE,
  captureLocationFailureAction,
  captureLocationFailureMessage,
} from "../core/captureLocationMessages";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

test("capture location failure copy is specific and maps to settings actions", () => {
  assert.match(CAPTURE_LOCATION_PERMISSION_DENIED_MESSAGE, /Open Settings/);
  assert.match(CAPTURE_LOCATION_PERMISSION_DENIED_MESSAGE, /Permissions > Location/);
  assert.match(CAPTURE_LOCATION_SERVICES_OFF_MESSAGE, /location is turned off/i);
  assert.match(CAPTURE_LOCATION_SERVICES_OFF_MESSAGE, /quick settings/i);

  assert.equal(
    captureLocationFailureAction("permission_denied"),
    "open_app_settings",
  );
  assert.equal(
    captureLocationFailureAction("location_services_off"),
    "open_location_settings",
  );
  assert.equal(captureLocationFailureAction("no_fix"), null);
  assert.equal(
    captureLocationFailureMessage("permission_denied"),
    CAPTURE_LOCATION_PERMISSION_DENIED_MESSAGE,
  );
});

test("camera capture resolves location with permission, services, and resume clear", () => {
  const capture = readFileSync(path.join(root, "app/capture.tsx"), "utf8");
  assert.match(capture, /resolveCountryForCameraCapture/);
  assert.match(capture, /captureLocationFailureMessage/);
  assert.match(capture, /CAPTURE_LOCATION_PERMISSION_DENIED_MESSAGE|captureLocationFailureMessage/);
  assert.match(capture, /label="Open Settings"/);
  assert.match(capture, /Linking\.openSettings/);
  assert.match(capture, /openDeviceLocationSettings/);
  assert.match(capture, /foregroundLocationGranted/);
  assert.match(capture, /NativeAppState\.addEventListener/);
  assert.doesNotMatch(capture, /PHOTO_GPS_REQUIRED_MESSAGE/);

  const loc = readFileSync(path.join(root, "device/location.ts"), "utf8");
  assert.match(loc, /resolveCountryForCameraCapture/);
  assert.match(loc, /requestForegroundPermissionsAsync/);
  assert.match(loc, /hasServicesEnabledAsync/);
  assert.match(loc, /LOCATION_SOURCE_SETTINGS/);
});