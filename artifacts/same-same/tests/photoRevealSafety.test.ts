import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  PHOTO_HOLD_REVEAL_MS,
  shouldForceRevealHold,
} from "../core/photoReveal";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

test("PHOTO_HOLD_REVEAL_MS force-reveals held photos", () => {
  assert.equal(PHOTO_HOLD_REVEAL_MS, 1500);
  assert.equal(
    shouldForceRevealHold({
      holding: true,
      revealed: false,
      elapsedMs: PHOTO_HOLD_REVEAL_MS,
    }),
    true,
  );
  assert.equal(
    shouldForceRevealHold({
      holding: true,
      revealed: false,
      elapsedMs: PHOTO_HOLD_REVEAL_MS - 1,
    }),
    false,
  );
});

test("Photo wires hold-reveal safety with onLoadEnd", () => {
  const photo = readFileSync(path.join(root, "components/Photo.tsx"), "utf8");
  assert.match(photo, /PHOTO_HOLD_REVEAL_MS/);
  assert.match(photo, /shouldForceRevealHold/);
  assert.match(photo, /onLoadEnd=\{beginSharpen\}/);
});
