import assert from "node:assert/strict";
import { test } from "node:test";

import { libraryGpsPickModalKind } from "../core/libraryGpsPickModal";

test("libraryGpsPickModalKind uses GpsAccessModal when services off", () => {
  assert.equal(
    libraryGpsPickModalKind({
      servicesOn: false,
      permission: {
        platform: "android",
        foregroundGranted: true,
        mediaLocationGranted: true,
      },
    }),
    "gps_access",
  );
});

test("libraryGpsPickModalKind uses GpsAccessModal when permissions block", () => {
  assert.equal(
    libraryGpsPickModalKind({
      servicesOn: true,
      permission: {
        platform: "android",
        foregroundGranted: false,
        mediaLocationGranted: false,
      },
    }),
    "gps_access",
  );
});

test("libraryGpsPickModalKind uses no-EXIF modal when access is fine", () => {
  assert.equal(
    libraryGpsPickModalKind({
      servicesOn: true,
      permission: {
        platform: "android",
        foregroundGranted: true,
        mediaLocationGranted: true,
      },
    }),
    "no_exif_gps",
  );
  assert.equal(
    libraryGpsPickModalKind({
      servicesOn: true,
      permission: {
        platform: "ios",
        foregroundGranted: true,
        mediaLocationGranted: null,
      },
    }),
    "no_exif_gps",
  );
});