/**
 * Top-photo bleed: a just-taken capture must not paint onto an unrelated Wave.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  localUriForPhotoId,
  pinMineUriForRemember,
  resolveWaveMineDisplayUri,
  sanitizeMineUriOnMerge,
  uriBelongsToPhoto,
} from "../core/waveMineUri";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

const ripples = [
  { photoId: "old-mine", localUri: "file:///old-mine.jpg" },
  { photoId: "new-capture", localUri: "file:///new-capture.jpg" },
];

test("uriBelongsToPhoto rejects a file owned by another Ripple", () => {
  assert.equal(uriBelongsToPhoto("file:///new-capture.jpg", "old-mine", ripples), false);
  assert.equal(uriBelongsToPhoto("file:///old-mine.jpg", "old-mine", ripples), true);
  assert.equal(uriBelongsToPhoto("https://cdn/old.jpg", "old-mine", ripples), true);
});

test("resolveWaveMineDisplayUri prefers matching Ripple file, never the last capture", () => {
  const wave = {
    mine: {
      photoId: "old-mine",
      // Bleed: sticky wrong file from a previous Match rememberWave.
      uri: "file:///new-capture.jpg",
      countryCode: "GB",
      takenAt: null,
    },
  };
  assert.equal(resolveWaveMineDisplayUri(wave, ripples), "file:///old-mine.jpg");
  assert.equal(
    resolveWaveMineDisplayUri(
      { mine: { ...wave.mine, uri: "https://cdn/old.jpg" } },
      ripples,
    ),
    "file:///old-mine.jpg",
  );
});

test("open fresh Wave after capture: top is not the just-taken unrelated photo", () => {
  const formed = {
    mine: {
      photoId: "old-mine",
      uri: "https://cdn/old-mine.jpg",
      countryCode: "GB",
      takenAt: null,
    },
  };
  // Match mistakenly offers the latest capture as myUri.
  const pinned = pinMineUriForRemember(
    formed.mine.photoId,
    "file:///new-capture.jpg",
    formed.mine.uri,
    ripples,
  );
  assert.notEqual(pinned, "file:///new-capture.jpg");
  assert.equal(pinned, "file:///old-mine.jpg");

  const display = resolveWaveMineDisplayUri(
    { mine: { ...formed.mine, uri: pinned } },
    ripples,
  );
  assert.equal(display, "file:///old-mine.jpg");
  assert.notEqual(display, "file:///new-capture.jpg");
});

test("sanitizeMineUriOnMerge clears foreign file:// on sync", () => {
  assert.equal(
    sanitizeMineUriOnMerge("old-mine", "file:///new-capture.jpg", ripples),
    null,
  );
  assert.equal(
    sanitizeMineUriOnMerge("old-mine", "file:///old-mine.jpg", ripples),
    "file:///old-mine.jpg",
  );
});

test("localUriForPhotoId never returns ripples[0] for a different id", () => {
  assert.equal(localUriForPhotoId("missing", ripples), null);
  assert.equal(localUriForPhotoId("new-capture", ripples), "file:///new-capture.jpg");
});

test("Wave screen and Match use ownership-checked mine URI helpers", () => {
  const waveScreen = readFileSync(path.join(root, "app/wave/[id].tsx"), "utf8");
  assert.match(waveScreen, /resolveWaveMineDisplayUri/);
  assert.match(waveScreen, /demoWaveBundledThumb/);
  assert.match(waveScreen, /WavePhotoTraceOverlay/);
  assert.doesNotMatch(waveScreen, /mineRipple\?\.localUri\s*\|\|\s*wave\.mine\.uri/);

  const match = readFileSync(path.join(root, "app/match.tsx"), "utf8");
  assert.match(match, /pinMineUriForRemember/);

  const app = readFileSync(path.join(root, "state/AppState.tsx"), "utf8");
  assert.match(app, /pinMineUriForRemember/);
  assert.match(app, /sanitizeMineUriOnMerge/);
  assert.match(app, /resolveWaveMineDisplayUri/);
});

test("wave photo trace is gated off without preview / __DEV__ flags", () => {
  const src = readFileSync(path.join(root, "core/wavePhotoTrace.ts"), "utf8");
  assert.match(src, /EXPO_PUBLIC_WAVE_PHOTO_TRACE/);
  assert.match(src, /EXPO_PUBLIC_TEST_PHOTOS/);
  assert.match(src, /__DEV__/);
  assert.match(src, /\[wave-photo-trace\]/);
});
