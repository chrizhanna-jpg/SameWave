import assert from "node:assert/strict";
import { test } from "node:test";

import { wavesCaughtHeadingMeta } from "../core/wavesCaughtHeading";

test("wavesCaughtHeadingMeta shows (N new)", () => {
  assert.equal(wavesCaughtHeadingMeta(0), "(0 new)");
  assert.equal(wavesCaughtHeadingMeta(1), "(1 new)");
  assert.equal(wavesCaughtHeadingMeta(12), "(12 new)");
});