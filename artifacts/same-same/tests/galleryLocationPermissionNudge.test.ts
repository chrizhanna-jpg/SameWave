import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  GALLERY_LOCATION_PERMISSION_NUDGE_ALLOW,
  GALLERY_LOCATION_PERMISSION_NUDGE_BODY,
  GALLERY_LOCATION_PERMISSION_NUDGE_SETTINGS,
  shouldShowGalleryLocationPermissionNudge,
} from "../core/galleryLocationPermissionNudge";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

test("nudge copy explains gallery location and country-only storage", () => {
  assert.match(GALLERY_LOCATION_PERMISSION_NUDGE_BODY, /gallery/i);
  assert.match(GALLERY_LOCATION_PERMISSION_NUDGE_BODY, /country/i);
  assert.equal(GALLERY_LOCATION_PERMISSION_NUDGE_ALLOW, "Allow location");
  assert.equal(GALLERY_LOCATION_PERMISSION_NUDGE_SETTINGS, "Open settings");
});

test("shouldShowGalleryLocationPermissionNudge only during library flow when OS access off", () => {
  assert.equal(
    shouldShowGalleryLocationPermissionNudge({
      platform: "android",
      libraryFlowActive: false,
      snapshot: {
        platform: "android",
        foregroundGranted: false,
        mediaLocationGranted: false,
      },
    }),
    false,
  );
  assert.equal(
    shouldShowGalleryLocationPermissionNudge({
      platform: "android",
      libraryFlowActive: true,
      snapshot: {
        platform: "android",
        foregroundGranted: true,
        mediaLocationGranted: true,
      },
    }),
    false,
  );
  assert.equal(
    shouldShowGalleryLocationPermissionNudge({
      platform: "android",
      libraryFlowActive: true,
      snapshot: {
        platform: "android",
        foregroundGranted: true,
        mediaLocationGranted: false,
      },
    }),
    true,
  );
});

test("ComposeRipple and Capture wire the gallery location banner + fix helper", () => {
  const compose = readFileSync(path.join(root, "components/ComposeRipple.tsx"), "utf8");
  const capture = readFileSync(path.join(root, "app/capture.tsx"), "utf8");
  const access = readFileSync(path.join(root, "device/photoLocationAccess.ts"), "utf8");
  for (const src of [compose, capture]) {
    assert.match(src, /GalleryLocationPermissionBanner/);
    assert.match(src, /shouldShowGalleryLocationPermissionNudge/);
    assert.match(src, /fixPhotoLocationAccess/);
    assert.match(src, /readCanRequestPhotoLocationAccess/);
  }
  assert.match(access, /Linking\.openSettings/);
  assert.match(access, /requestForegroundPermissionsAsync/);
  assert.match(access, /requestPermissionsAsync\(false,\s*\[\]\)/);
});