import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  LIBRARY_PHOTO_GPS_EXIF_ONLY_POLICY,
  LIBRARY_PHOTO_GPS_POLICY_MARKER,
} from "../core/libraryPhotoGpsPolicy";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.join(here, "../../..");

function read(rel: string): string {
  return readFileSync(path.join(here, "..", rel), "utf8");
}

test("policy marker and copy document EXIF-only gallery rule", () => {
  assert.equal(LIBRARY_PHOTO_GPS_POLICY_MARKER, "samewave-library-exif-gps-only");
  assert.match(LIBRARY_PHOTO_GPS_EXIF_ONLY_POLICY, /embedded in the photo/i);
  assert.match(LIBRARY_PHOTO_GPS_EXIF_ONLY_POLICY, /Never substitute/i);
});

test("RULES.md and PHOTO_LOCATION_POLICY.md state gallery EXIF-only, no live GPS fallback", () => {
  const rules = readFileSync(path.join(repoRoot, "RULES.md"), "utf8");
  const spec = readFileSync(path.join(repoRoot, "docs/PHOTO_LOCATION_POLICY.md"), "utf8");
  assert.match(rules, /Gallery EXIF GPS only/);
  assert.match(rules, /never live phone GPS for library/i);
  assert.match(rules, /PHOTO_LOCATION_POLICY\.md/);
  assert.match(spec, /Never fall back to the phone.s live GPS/i);
  assert.match(spec, /In-app camera capture/);
});

test("sendRipple uses countryHere only on camera path when coords missing", () => {
  const appState = read("state/AppState.tsx");
  assert.match(
    appState,
    /draft\.photo\.coords != null[\s\S]*countryAt\(draft\.photo\.coords\)[\s\S]*draft\.photo\.source === "camera"[\s\S]*countryHere/,
  );
});

test("ComposeRipple warms live GPS only for camera drafts, not library", () => {
  const compose = read("components/ComposeRipple.tsx");
  assert.match(compose, /shot\.source !== "camera"/);
  assert.match(compose, /coordsHere/);
  assert.doesNotMatch(
    compose,
    /shot\.source === "library"[\s\S]{0,120}coordsHere/,
  );
});

test("chooseFromLibrary does not attach peekWarmCoords or coordsHere", () => {
  const photos = read("device/photos.ts");
  assert.doesNotMatch(photos, /peekWarmCoords/);
  assert.doesNotMatch(photos, /coordsHere/);
  assert.doesNotMatch(photos, /countryHere/);
  assert.match(photos, /source: "library"/);
});

test("library pick modal flow does not promise live GPS fallback", () => {
  const core = readFileSync(path.join(here, "../core/libraryGpsPickModal.ts"), "utf8");
  assert.match(core, /no live GPS fallback for library/i);
  const capture = read("app/capture.tsx");
  const compose = read("components/ComposeRipple.tsx");
  for (const src of [capture, compose]) {
    assert.match(src, /LibraryPhotoNoGpsModal/);
    assert.match(src, /resolveLibraryGpsPickModalKind/);
  }
});