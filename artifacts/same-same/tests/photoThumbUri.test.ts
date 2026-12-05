import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  PHOTO_THUMB_MAX_WIDTH,
  photoThumbUriFromDisplay,
} from "../core/photoThumbUri";
import { PHOTO_BLUR_IN_MS } from "../core/photoBlurIn";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

test("photoThumbUriFromDisplay maps R2 display → deck-preview", () => {
  assert.equal(PHOTO_THUMB_MAX_WIDTH, 400);
  assert.equal(
    photoThumbUriFromDisplay("https://pub.example/photos/abc/display"),
    "https://pub.example/photos/abc/deck-preview",
  );
  assert.equal(
    photoThumbUriFromDisplay("https://pub.example/photos/abc/display?x=1"),
    "https://pub.example/photos/abc/deck-preview?x=1",
  );
});

test("photoThumbUriFromDisplay adds w=400 on /api/photos/:id/image", () => {
  assert.equal(
    photoThumbUriFromDisplay("https://samewave.onrender.com/api/photos/abc/image"),
    "https://samewave.onrender.com/api/photos/abc/image?w=400",
  );
  assert.equal(
    photoThumbUriFromDisplay("/api/photos/abc/image"),
    "/api/photos/abc/image?w=400",
  );
  assert.equal(
    photoThumbUriFromDisplay("/api/photos/abc/image?foo=1"),
    "/api/photos/abc/image?foo=1&w=400",
  );
});

test("photoThumbUriFromDisplay returns null for unknown shapes", () => {
  assert.equal(photoThumbUriFromDisplay(null), null);
  assert.equal(photoThumbUriFromDisplay("file:///tmp/a.jpg"), null);
  assert.equal(photoThumbUriFromDisplay("data:image/jpeg;base64,xx"), null);
});

test("blur-in hold is Instagram-short (not a full second-plus)", () => {
  assert.equal(PHOTO_BLUR_IN_MS, 350);
  assert.ok(PHOTO_BLUR_IN_MS < 500);
});

test("Photo uses memory-disk cache and progressive thumb placeholder", () => {
  const photo = readFileSync(path.join(root, "components/Photo.tsx"), "utf8");
  assert.match(photo, /cachePolicy="memory-disk"/);
  assert.match(photo, /thumbUri/);
  assert.match(photo, /placeholder=\{placeholderSource/);
});

test("Wave pair + Waves list prefetch thumbs and pass thumbUri", () => {
  const wave = readFileSync(path.join(root, "app/wave/[id].tsx"), "utf8");
  const waves = readFileSync(path.join(root, "app/(tabs)/waves.tsx"), "utf8");
  assert.match(wave, /photoThumbUriFromDisplay/);
  assert.match(wave, /Image\.prefetch/);
  assert.match(wave, /thumbUri:/);
  assert.match(waves, /photoThumbUriFromDisplay/);
  assert.match(waves, /Image\.prefetch/);
  assert.match(waves, /thumbUri=\{thumbUri\}/);
});

test("server image Cache-Control is immutable; deck sizes 1080/400", () => {
  const headers = readFileSync(
    path.join(root, "../api-server/src/lib/photoImageHeaders.ts"),
    "utf8",
  );
  const encode = readFileSync(
    path.join(root, "../api-server/src/lib/photoDisplayEncode.ts"),
    "utf8",
  );
  const client = readFileSync(path.join(root, "device/photos.ts"), "utf8");
  assert.match(headers, /private, max-age=31536000, immutable/);
  assert.match(encode, /DECK_DISPLAY_WIDTH = 1080/);
  assert.match(encode, /DECK_PREVIEW_WIDTH = 400/);
  assert.match(client, /width: 1080/);
  assert.match(client, /width: 400/);
});
