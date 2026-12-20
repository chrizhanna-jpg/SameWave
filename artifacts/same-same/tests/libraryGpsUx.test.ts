import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  BUILD_79_SHIP_MARKER,
  BUILD_80_SHIP_MARKER,
  libraryGpsProblemAction,
} from "../core/libraryGpsUx";

const here = path.dirname(fileURLToPath(import.meta.url));

test("libraryGpsProblemAction always offers settings when services are on", () => {
  assert.equal(libraryGpsProblemAction(true), "open_app_settings");
  assert.equal(libraryGpsProblemAction(false), "open_location_settings");
});

test("library GPS flows open access or no-EXIF modal on missing coordinates", () => {
  const capture = readFileSync(path.join(here, "../app/capture.tsx"), "utf8");
  const compose = readFileSync(path.join(here, "../components/ComposeRipple.tsx"), "utf8");
  const home = readFileSync(path.join(here, "../app/(tabs)/home.tsx"), "utf8");
  for (const src of [capture, compose, home]) {
    assert.match(src, /GpsAccessModal/);
    assert.match(src, /LibraryPhotoNoGpsModal/);
    assert.match(src, /libraryMissingGps/);
    assert.match(src, /resolveLibraryGpsPickModalKind/);
  }
  assert.match(capture, /problemBelow/);
  assert.doesNotMatch(capture, /position:\s*"absolute"[\s\S]*problem/);
  assert.match(home, /sceneSpacer/);
  assert.match(home, /mainColumn/);
});

test("Build 79 ship marker is defined for bundle checks", () => {
  assert.equal(BUILD_79_SHIP_MARKER, "samewave-build-79-gps-access-modal");
});

test("Build 80 ship marker is defined for bundle checks", () => {
  assert.equal(BUILD_80_SHIP_MARKER, "samewave-build-80-no-gps-gallery-modal");
});