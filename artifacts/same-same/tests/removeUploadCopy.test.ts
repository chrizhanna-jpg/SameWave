import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  PAST_MOMENTS_REMOVE_HINT,
  REMOVE_UPLOAD_CONFIRM_BODY,
  REMOVE_UPLOAD_CONFIRM_CONFIRM,
  REMOVE_UPLOAD_CONFIRM_TITLE,
} from "../core/removeUpload";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

test("Past moments remove-upload confirm copy", () => {
  assert.equal(REMOVE_UPLOAD_CONFIRM_TITLE, "Remove this upload?");
  assert.equal(
    PAST_MOMENTS_REMOVE_HINT,
    "Removing a moment clears its Ripples. Your Waves stay.",
  );
  assert.equal(
    REMOVE_UPLOAD_CONFIRM_BODY,
    "This removes the moment and any Ripples linked to it, including ones from other people. Waves you've already made won't be affected. Use Undo wave for those.",
  );
  const past = readFileSync(path.join(root, "app/account-past-moments.tsx"), "utf8");
  assert.match(past, /PAST_MOMENTS_REMOVE_HINT/);

  const legal = readFileSync(path.join(root, "../api-server/src/routes/legal.ts"), "utf8");
  assert.match(legal, /<strong>Removing a moment:<\/strong>/);
  assert.match(legal, /Ripples linked to it, including ones from other people/);
  assert.match(legal, /Use Undo wave for those\./);
  assert.equal(REMOVE_UPLOAD_CONFIRM_CONFIRM, "Remove upload");

  const layout = readFileSync(path.join(root, "app/_layout.tsx"), "utf8");
  assert.match(layout, /RippleRemovedNoticeBanner/);

  const demo = readFileSync(path.join(root, "core/demoInbox.ts"), "utf8");
  assert.match(demo, /demoRippleRemovedNoticePending/);
});