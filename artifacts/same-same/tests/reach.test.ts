import assert from "node:assert/strict";
import { test } from "node:test";

import { MATCH, travellingRipple, withReachPass } from "../core/reach";
import type { Ripple, Wave } from "../core/types";

const NOW = Date.parse("2026-11-01T12:00:00Z");
const HOUR = 60 * 60 * 1000;

const ripple = (overrides: Partial<Ripple> = {}): Ripple => ({
  photoId: "mine-1",
  sentAt: new Date(NOW - HOUR).toISOString(),
  localUri: null,
  countryCode: "GB",
  emotion: null,
  topic: null,
  vibe: null,
  hasRecording: false,
  theme: "coffee",
  tags: [],
  subjects: [],
  reach: { passes: 0, lastPassAt: null, offeredIds: [] },
  ...overrides,
});

const wave = (id: string, myPhotoId: string): Wave => ({
  id,
  formedAt: "2026-10-31T00:00:00Z",
  mine: { photoId: myPhotoId, uri: null, countryCode: "GB", takenAt: null },
  theirs: { photoId: `${id}-theirs`, uri: null, countryCode: "FR", takenAt: null },
});

test("only the latest Ripple is travelling until its Wave or the window ends", () => {
  const latest = ripple({ photoId: "new" });
  const earlier = ripple({ photoId: "old", sentAt: new Date(NOW - 30 * HOUR).toISOString() });
  assert.equal(travellingRipple([latest, earlier], [], NOW)?.photoId, "new");
  assert.equal(travellingRipple([latest, earlier], [wave("w", "new")], NOW), null);
  assert.equal(travellingRipple([], [], NOW), null);
  const stale = ripple({ sentAt: new Date(NOW - 9 * 24 * HOUR).toISOString() });
  assert.equal(travellingRipple([stale], [], NOW), null);
  assert.equal(MATCH.travelWindowMs, 7 * 24 * HOUR);
});

test("finishMatchLook storage keeps earlier offers and counts the pass", () => {
  const next = withReachPass(
    ripple({ reach: { passes: 1, lastPassAt: null, offeredIds: ["a"] } }),
    ["b", "a"],
    NOW,
  );
  assert.equal(next.reach.passes, 2);
  assert.deepEqual(next.reach.offeredIds, ["a", "b"]);
  assert.equal(next.reach.lastPassAt, new Date(NOW).toISOString());
});