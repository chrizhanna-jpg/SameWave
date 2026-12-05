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
  assert.equal(PHOTO_THUMB_MAX_WIDTH, 480);
  assert.equal(
    photoThumbUriFromDisplay("https://pub.example/photos/abc/display"),
    "https://pub.example/photos/abc/deck-preview",
  );
  assert.equal(
    photoThumbUriFromDisplay(
      "https://pub-3a1b018107ce45e59f0b7de33b8f4f04.r2.dev/photos/abc/display",
    ),
    "https://pub-3a1b018107ce45e59f0b7de33b8f4f04.r2.dev/photos/abc/deck-preview",
  );
});

test("photoThumbUriFromDisplay adds w=480 on /api/photos/:id/image", () => {
  assert.equal(
    photoThumbUriFromDisplay("https://samewave.onrender.com/api/photos/abc/image"),
    "https://samewave.onrender.com/api/photos/abc/image?w=480",
  );
  assert.equal(
    photoThumbUriFromDisplay("/api/photos/abc/image"),
    "/api/photos/abc/image?w=480",
  );
});

test("photoThumbUriFromDisplay returns null for unknown shapes", () => {
  assert.equal(photoThumbUriFromDisplay(null), null);
  assert.equal(photoThumbUriFromDisplay("file:///tmp/a.jpg"), null);
  assert.equal(photoThumbUriFromDisplay("data:image/jpeg;base64,xx"), null);
});

test("blur settle is short (~200ms) after load — not a fixed 1.5s hold", () => {
  assert.equal(PHOTO_BLUR_IN_MS, 200);
});

test("Photo paints deck-preview under display and uses memory-disk", () => {
  const photo = readFileSync(path.join(root, "components/Photo.tsx"), "utf8");
  assert.match(photo, /cachePolicy="memory-disk"/);
  assert.match(photo, /thumbUri/);
  assert.match(photo, /Cached deck-preview first/);
  assert.match(photo, /showThumb/);
  assert.match(photo, /displayReady/);
  assert.match(photo, /PHOTO_BLUR_IN_MS/);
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

test("Wave ceremony sharpen stays on motion.waveSharpen (not PHOTO_BLUR_IN_MS)", () => {
  const wave = readFileSync(path.join(root, "app/wave/[id].tsx"), "utf8");
  assert.match(wave, /motion\.waveSharpen/);
  assert.doesNotMatch(wave, /blurInHoldMs:\s*PHOTO_BLUR_IN_MS/);
});

test("server /image Cache-Control immutable; encode sizes stay 960/480", () => {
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
  assert.match(encode, /DECK_DISPLAY_WIDTH = 960/);
  assert.match(encode, /DECK_PREVIEW_WIDTH = 480/);
  assert.match(client, /width: 960/);
  assert.match(client, /width: 480/);
});
