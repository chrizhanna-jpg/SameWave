import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  PHOTO_LOCATION_RATIONALE_BODY,
  PHOTO_LOCATION_RATIONALE_TITLE,
  photoLocationAccountAllowed,
  photoLocationAccountRowVisible,
  photoLocationPermissionBlocksGps,
  PHOTO_LOCATION_FIX_LABEL,
  photoLocationAccountValueLabel,
  shouldShowPhotoLocationRationale,
} from "../core/photoLocationPermission";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

test("Android Allowed requires foreground and media location", () => {
  const allowed = photoLocationAccountAllowed({
    platform: "android",
    foregroundGranted: true,
    mediaLocationGranted: true,
  });
  assert.equal(allowed, true);
  assert.equal(
    photoLocationAccountValueLabel({
      platform: "android",
      foregroundGranted: true,
      mediaLocationGranted: false,
    }),
    "Not allowed",
  );
});

test("iOS uses foreground location only for the Account row", () => {
  assert.equal(
    photoLocationAccountAllowed({
      platform: "ios",
      foregroundGranted: true,
      mediaLocationGranted: null,
    }),
    true,
  );
  assert.equal(
    photoLocationAccountAllowed({
      platform: "ios",
      foregroundGranted: false,
      mediaLocationGranted: null,
    }),
    false,
  );
});

test("one-time rationale only when undetermined and educating", () => {
  assert.equal(
    shouldShowPhotoLocationRationale({
      phase: "undetermined",
      educate: true,
      rationaleAlreadyExplained: false,
    }),
    true,
  );
  assert.equal(
    shouldShowPhotoLocationRationale({
      phase: "undetermined",
      educate: false,
      rationaleAlreadyExplained: false,
    }),
    false,
  );
  assert.equal(
    shouldShowPhotoLocationRationale({
      phase: "undetermined",
      educate: true,
      rationaleAlreadyExplained: true,
    }),
    false,
  );
  assert.equal(
    shouldShowPhotoLocationRationale({
      phase: "denied",
      educate: true,
      rationaleAlreadyExplained: false,
    }),
    false,
  );
});

test("Chris copy for Photo location rationale", () => {
  assert.equal(PHOTO_LOCATION_RATIONALE_TITLE, "Photo location");
  assert.match(PHOTO_LOCATION_RATIONALE_BODY, /only stores the country/);
  assert.match(PHOTO_LOCATION_RATIONALE_BODY, /never your exact position/);
});

test("photoLocationPermissionBlocksGps mirrors Account Allowed", () => {
  assert.equal(PHOTO_LOCATION_FIX_LABEL, "Open settings");
  assert.equal(photoLocationPermissionBlocksGps(null), false);
  assert.equal(
    photoLocationPermissionBlocksGps({
      platform: "ios",
      foregroundGranted: true,
      mediaLocationGranted: null,
    }),
    false,
  );
  assert.equal(
    photoLocationPermissionBlocksGps({
      platform: "android",
      foregroundGranted: false,
      mediaLocationGranted: false,
    }),
    true,
  );
});

test("Account wires Photo location row, AppState refresh, and settings Fix", () => {
  const account = readFileSync(path.join(root, "app/account.tsx"), "utf8");
  const layout = readFileSync(path.join(root, "app/_layout.tsx"), "utf8");
  assert.equal(photoLocationAccountRowVisible("android"), true);
  assert.match(account, /readPhotoLocationPermissionSnapshot/);
  assert.match(account, /AppState\.addEventListener/);
  assert.match(account, /PHOTO_LOCATION_FIX_LABEL/);
  assert.match(account, /OpenSettingsButton/);
  assert.match(account, /useUser/);
  assert.match(account, /Signed in as/);
  assert.match(layout, /PhotoLocationRationaleHost/);
});