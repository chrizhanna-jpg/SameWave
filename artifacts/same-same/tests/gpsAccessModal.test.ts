import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  gpsAccessModalButtons,
  gpsAccessModalReadyToDismiss,
  GPS_ACCESS_MODAL_HEADLINE,
  type GpsAccessSnapshot,
} from "../core/gpsAccessModal";
import { BUILD_79_SHIP_MARKER, BUILD_80_SHIP_MARKER } from "../core/libraryGpsUx";

const here = path.dirname(fileURLToPath(import.meta.url));

const grantedOn: GpsAccessSnapshot = {
  servicesOn: true,
  foregroundGranted: true,
  canAskForeground: true,
};

test("gpsAccessModalReadyToDismiss needs services and foreground permission", () => {
  assert.equal(gpsAccessModalReadyToDismiss(grantedOn), true);
  assert.equal(
    gpsAccessModalReadyToDismiss({ ...grantedOn, servicesOn: false }),
    false,
  );
  assert.equal(
    gpsAccessModalReadyToDismiss({ ...grantedOn, foregroundGranted: false }),
    false,
  );
});

test("upload variant offers allow prompt when permission can be requested", () => {
  const snap: GpsAccessSnapshot = {
    servicesOn: true,
    foregroundGranted: false,
    canAskForeground: true,
  };
  assert.deepEqual(gpsAccessModalButtons(snap, "upload"), ["allow_foreground"]);
});

test("upload variant offers device GPS when services off", () => {
  const snap: GpsAccessSnapshot = {
    servicesOn: false,
    foregroundGranted: false,
    canAskForeground: false,
  };
  assert.deepEqual(gpsAccessModalButtons(snap, "upload"), [
    "turn_on_device_gps",
    "open_app_permissions",
  ]);
});

test("library variant always offers device GPS and app permissions paths", () => {
  assert.deepEqual(gpsAccessModalButtons(grantedOn, "library"), [
    "turn_on_device_gps",
    "open_app_permissions",
  ]);
  const snap: GpsAccessSnapshot = {
    servicesOn: false,
    foregroundGranted: false,
    canAskForeground: true,
  };
  assert.deepEqual(gpsAccessModalButtons(snap, "library"), [
    "allow_foreground",
    "turn_on_device_gps",
    "open_app_permissions",
  ]);
});

test("headline copy matches Build 79 GPS UX requirement", () => {
  assert.match(
    GPS_ACCESS_MODAL_HEADLINE,
    /phone's GPS is turned on and SameWave has permission/,
  );
});

test("Ripple, Camera, and Home use GpsAccessModal instead of scroll-bottom warnings", () => {
  const capture = readFileSync(path.join(here, "../app/capture.tsx"), "utf8");
  const compose = readFileSync(path.join(here, "../components/ComposeRipple.tsx"), "utf8");
  const home = readFileSync(path.join(here, "../app/(tabs)/home.tsx"), "utf8");
  const modal = readFileSync(path.join(here, "../components/GpsAccessModal.tsx"), "utf8");

  assert.match(modal, /Modal[\s\S]*transparent[\s\S]*animationType="fade"/);
  assert.match(modal, /openDeviceLocationSettings/);
  assert.match(modal, /requestForegroundPermissionsAsync/);
  assert.match(modal, /Linking\.openSettings/);

  for (const src of [capture, compose, home]) {
    assert.match(src, /GpsAccessModal/);
    assert.match(src, /libraryMissingGps/);
    assert.match(src, /resolveLibraryGpsPickModalKind/);
  }
  assert.doesNotMatch(compose, /LibraryGpsProblem/);
  assert.doesNotMatch(home, /LibraryGpsProblem/);
  assert.match(compose, /openGpsModal\("upload"\)/);
});

test("Build 79 ship marker is defined for bundle checks", () => {
  assert.equal(BUILD_79_SHIP_MARKER, "samewave-build-79-gps-access-modal");
});

test("Build 80 ship marker is defined for bundle checks", () => {
  assert.equal(BUILD_80_SHIP_MARKER, "samewave-build-80-no-gps-gallery-modal");
});