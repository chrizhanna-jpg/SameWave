import assert from "node:assert/strict";
import { test } from "node:test";

import { emptyReach, mergeRipples, newRipple } from "../core/history";

test("new Ripple starts with empty reach (per-upload session)", () => {
  const r = newRipple({
    photoId: "p1",
    sentAt: new Date().toISOString(),
    localUri: null,
    countryCode: "GB",
    emotion: null,
    topic: null,
    hasRecording: false,
    theme: "coffee",
    tags: [],
    subjects: [],
  });
  assert.deepEqual(r.reach, emptyReach());
});

test("mergeRipples keeps newest first; reach reset is an AppState upload concern", () => {
  const older = newRipple({
    photoId: "old",
    sentAt: "2020-01-01T00:00:00Z",
    localUri: null,
    countryCode: null,
    emotion: null,
    topic: null,
    hasRecording: false,
    theme: "",
    tags: [],
    subjects: [],
  });
  older.reach.offeredIds = ["seen-1"];
  const newer = newRipple({
    photoId: "new",
    sentAt: "2026-01-01T00:00:00Z",
    localUri: null,
    countryCode: null,
    emotion: null,
    topic: null,
    hasRecording: false,
    theme: "",
    tags: [],
    subjects: [],
  });
  const merged = mergeRipples([newer], [older]);
  assert.equal(merged[0]!.photoId, "new");
  assert.deepEqual(merged[0]!.reach.offeredIds, []);
});