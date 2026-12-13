import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  needsAuthPhotoImageUrl,
  resolvePrefetchImageUrl,
} from "../core/authenticatedImagePrefetch";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

test("needsAuthPhotoImageUrl detects SameWave authed image streams", () => {
  assert.equal(
    needsAuthPhotoImageUrl("https://samewave.onrender.com/api/photos/11111111-1111-4111-8111-111111111111/image"),
    true,
  );
  assert.equal(
    needsAuthPhotoImageUrl(
      "https://pub-3a1b018107ce45e59f0b7de33b8f4f04.r2.dev/photos/11111111-1111-4111-8111-111111111111/deck-preview",
    ),
    false,
  );
});

test("resolvePrefetchImageUrl absolutizes relative api image paths", () => {
  assert.match(
    resolvePrefetchImageUrl("/api/photos/11111111-1111-4111-8111-111111111111/image"),
    /^https?:\/\/.+\/api\/photos\//,
  );
});

test("match candidate prefetch stays public-only; on-screen Photo still warms authed tops", () => {
  const prefetch = readFileSync(path.join(root, "core/matchCandidatePrefetch.ts"), "utf8");
  assert.doesNotMatch(prefetch, /photoSource/);
  assert.doesNotMatch(prefetch, /warmAuthedSource/);
  assert.match(prefetch, /needsAuthPhotoImageUrl/);

  const device = readFileSync(path.join(root, "device/expoImagePrefetch.ts"), "utf8");
  assert.match(device, /Image\.prefetch/);
  assert.match(device, /headers/);

  const match = readFileSync(path.join(root, "app/match.tsx"), "utf8");
  assert.match(match, /prefetchMatchCandidateImages/);
  assert.match(match, /prefetchImageSource/);
  assert.doesNotMatch(match, /warmAuthedSource: prefetchImageSource/);
  assert.doesNotMatch(match, /Image\.prefetch/);
});