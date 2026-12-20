import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  coordsFromExif,
  isRedactedGpsExif,
  sanitizeGpsCoords,
  takenAtFromExif,
} from "../core/photoGps";
import { LIBRARY_GPS_REQUIRED_MESSAGE } from "../core/captureCountry";

const here = path.dirname(fileURLToPath(import.meta.url));

test("sanitizeGpsCoords rejects null, NaN, out-of-range, and 0,0 redaction", () => {
  assert.equal(sanitizeGpsCoords(null), null);
  assert.equal(sanitizeGpsCoords({ latitude: NaN, longitude: 1 }), null);
  assert.equal(sanitizeGpsCoords({ latitude: 1, longitude: Number.NaN }), null);
  assert.equal(sanitizeGpsCoords({ latitude: 91, longitude: 0.1 }), null);
  assert.equal(sanitizeGpsCoords({ latitude: 0, longitude: 0 }), null);
  assert.deepEqual(sanitizeGpsCoords({ latitude: 51.5, longitude: -0.12 }), {
    latitude: 51.5,
    longitude: -0.12,
  });
});

test("coordsFromExif treats Android zeroed GPS IFD as redacted, not 0,0", () => {
  const redacted = {
    GPSLatitude: 0,
    GPSLongitude: 0,
    GPSLatitudeRef: "N",
    GPSLongitudeRef: "E",
  };
  assert.equal(coordsFromExif(redacted), null);
  assert.equal(isRedactedGpsExif(redacted), true);

  const nested = {
    GPS: {
      Latitude: 0,
      Longitude: 0,
      LatitudeRef: "N",
      LongitudeRef: "W",
    },
  };
  assert.equal(coordsFromExif(nested), null);
  assert.equal(isRedactedGpsExif(nested), true);

  const real = {
    GPSLatitude: [51, 30, 0],
    GPSLongitude: [0, 7, 0],
    GPSLatitudeRef: "N",
    GPSLongitudeRef: "W",
  };
  const coords = coordsFromExif(real);
  assert.ok(coords);
  assert.ok(Math.abs(coords!.latitude - 51.5) < 0.001);
  assert.ok(Math.abs(coords!.longitude - -0.1167) < 0.001);
  assert.equal(isRedactedGpsExif(real), false);

  assert.equal(coordsFromExif(null), null);
  assert.equal(isRedactedGpsExif({ Make: "Google" }), false);
});

test("takenAtFromExif parses camera local times", () => {
  assert.equal(
    takenAtFromExif({ DateTimeOriginal: "2026:10:30 08:10:00", OffsetTimeOriginal: "+00:00" }),
    "2026-10-30T08:10:00.000Z",
  );
  assert.equal(takenAtFromExif(null), null);
});

test("LIBRARY_GPS_REQUIRED_MESSAGE explains media location and Camera Save location", () => {
  assert.match(LIBRARY_GPS_REQUIRED_MESSAGE, /media location/i);
  assert.match(LIBRARY_GPS_REQUIRED_MESSAGE, /Save location/i);
  assert.match(LIBRARY_GPS_REQUIRED_MESSAGE, /Android/i);
});

test("library pick requests media access without downgrading and falls back to original GPS", () => {
  const photos = readFileSync(path.join(here, "../device/photos.ts"), "utf8");
  const access = readFileSync(path.join(here, "../device/androidGalleryAccess.ts"), "utf8");
  assert.match(photos, /expo-media-library\/legacy/);
  assert.match(photos, /ensureAndroidGalleryGpsAccess/);
  assert.match(photos, /getAssetInfoAsync/);
  assert.match(access, /getPermissionsAsync/);
  assert.match(access, /accessPrivileges/);
  assert.match(access, /READ_MEDIA|photo/);
  assert.match(access, /requestPermissionsAsync\(false,\s*\[\]\)/);
  assert.match(photos, /sanitizeGpsCoords/);
  assert.match(photos, /coordsFromMediaLibraryAsset|asset\.assetId/);
});

test("Android library GPS resolves MediaLibrary before picker EXIF on a single legacy pick", () => {
  const photos = readFileSync(path.join(here, "../device/photos.ts"), "utf8");
  assert.match(photos, /ANDROID_LIBRARY_GPS_RESOLVE_ORDER/);
  assert.match(photos, /"mediaLibraryAssetInfo"/);
  assert.match(photos, /"pickerExif"/);
  assert.doesNotMatch(photos, /"legacyImagePicker"/);
  const resolveFn = photos.indexOf("async function resolveLibraryGps");
  const mediaCall = photos.indexOf("coordsFromMediaLibraryAsset", resolveFn);
  const exifCall = photos.indexOf("coordsFromExif(pickerExif)", resolveFn);
  assert.ok(mediaCall > resolveFn && exifCall > mediaCall, "resolveLibraryGps calls MediaLibrary before picker EXIF");

  const chooseFn = photos.indexOf("export async function chooseFromLibrary");
  const chooseBodyEnd = photos.indexOf("export async function", chooseFn + 1);
  const chooseBody =
    chooseBodyEnd > chooseFn ? photos.slice(chooseFn, chooseBodyEnd) : photos.slice(chooseFn);
  const pickerLaunches = (chooseBody.match(/launchImageLibraryAsync/g) ?? []).length;
  assert.equal(pickerLaunches, 1, "chooseFromLibrary opens the picker exactly once");

  assert.match(chooseBody, /useLegacyPicker\s*=\s*Platform\.OS === "android"/);
  assert.match(chooseBody, /libraryPickerOptions\(slot\.aspectRatio, useLegacyPicker\)/);
  assert.doesNotMatch(chooseBody, /libraryPickerOptions\(slot\.aspectRatio, false\)/);
  assert.doesNotMatch(chooseBody, /libraryPickerOptions\(slot\.aspectRatio, true\)/);
});

test("app.json declares ACCESS_MEDIA_LOCATION and READ_MEDIA via media-library plugin", () => {
  const appJson = readFileSync(path.join(here, "../app.json"), "utf8");
  assert.match(appJson, /android\.permission\.ACCESS_MEDIA_LOCATION/);
  assert.match(appJson, /expo-media-library/);
  assert.match(appJson, /isAccessMediaLocationEnabled":\s*true/);
  assert.match(appJson, /"granularPermissions":\s*\[\s*"photo"\s*\]/);
  assert.doesNotMatch(appJson, /blockedPermissions/);
});

test("library UI opens GPS modals on missing EXIF, not bare no-GPS", () => {
  const capture = readFileSync(path.join(here, "../app/capture.tsx"), "utf8");
  const compose = readFileSync(path.join(here, "../components/ComposeRipple.tsx"), "utf8");
  const home = readFileSync(path.join(here, "../app/(tabs)/home.tsx"), "utf8");
  const modal = readFileSync(path.join(here, "../components/GpsAccessModal.tsx"), "utf8");
  const noExif = readFileSync(path.join(here, "../components/LibraryPhotoNoGpsModal.tsx"), "utf8");
  for (const src of [capture, compose, home]) {
    assert.match(src, /GpsAccessModal/);
    assert.match(src, /LibraryPhotoNoGpsModal/);
    assert.match(src, /libraryMissingGps/);
    assert.match(src, /resolveLibraryGpsPickModalKind/);
  }
  assert.match(noExif, /LIBRARY_PHOTO_NO_GPS_HEADLINE/);
  const core = readFileSync(path.join(here, "../core/gpsAccessModal.ts"), "utf8");
  assert.match(modal, /GPS_ACCESS_BUTTON_LABEL/);
  assert.match(core, /open_app_permissions/);
  assert.match(core, /Open app permissions/);
  assert.match(capture, /peekWarmCoords\(\)/);
  assert.doesNotMatch(capture, /resolveCountryForCameraCapture/);
  assert.match(compose, /UPLOAD_FINDING_REGION_MESSAGE/);
  assert.match(compose, /UPLOAD_LOCATION_NEEDED_MESSAGE/);
  assert.match(compose, /openGpsModal\("upload"\)/);
});
