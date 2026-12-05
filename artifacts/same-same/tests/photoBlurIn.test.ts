import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

import {
  PHOTO_BLUR_IN_MS,
  PHOTO_BLUR_IN_RADIUS,
  blurInRadiusAt,
} from "../core/photoBlurIn";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

test("blur-in starts soft and sharpens after the hold", () => {
  assert.equal(blurInRadiusAt(-1), PHOTO_BLUR_IN_RADIUS);
  assert.equal(blurInRadiusAt(0), PHOTO_BLUR_IN_RADIUS);
  assert.equal(blurInRadiusAt(PHOTO_BLUR_IN_MS - 1), PHOTO_BLUR_IN_RADIUS);
  assert.equal(blurInRadiusAt(PHOTO_BLUR_IN_MS), 0);
  assert.equal(blurInRadiusAt(PHOTO_BLUR_IN_MS + 50), 0);
});

test("blur-in radius matches the Wave ceremony soft start", () => {
  assert.equal(PHOTO_BLUR_IN_RADIUS, 16);
  assert.equal(PHOTO_BLUR_IN_MS, 1500);
});

test("blurPreview hold is zero; non-preview blur-in still uses PHOTO_BLUR_IN_MS", () => {
  assert.equal(blurInRadiusAt(0, 0), 0);
  assert.equal(blurInRadiusAt(-1, 0), PHOTO_BLUR_IN_RADIUS);
});

test("Photo advances blurElapsed when blurInHoldMs lengthens after arm", () => {
  const photoSrc = readFileSync(join(root, "components/Photo.tsx"), "utf8");
  assert.match(photoSrc, /sharpenArmed\.current/);
  assert.match(
    photoSrc,
    /Match Pass soft-reveals with a short holdMs[\s\S]*setBlurElapsed\(holdMs\)/,
  );
  assert.match(photoSrc, /\[blurIn, holdMs\]/);
});
