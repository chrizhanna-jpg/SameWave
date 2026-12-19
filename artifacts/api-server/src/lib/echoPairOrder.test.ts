import assert from "node:assert/strict";
import { test } from "node:test";

import { frameEchoSidesForViewer, orderPair } from "./echoPairOrder.ts";

test("orderPair attaches payload to lexicographic low/high photo ids (a < b)", () => {
  const pair = orderPair(
    "aa-0001",
    "bb-0002",
    { userId: "user-a" },
    { userId: "user-b" },
  );
  assert.equal(pair.lowId, "aa-0001");
  assert.equal(pair.highId, "bb-0002");
  assert.deepEqual(pair.lowPayload, { userId: "user-a" });
  assert.deepEqual(pair.highPayload, { userId: "user-b" });
});

test("orderPair when voter photo sorts high (elf upload vs holly target)", () => {
  const pair = orderPair(
    "9cb549f5-52e7-419d-bf41-611c72f97cff",
    "04396a0b-3d77-459f-bb03-ed7c7084d036",
    { userId: "elf-uploader" },
    { userId: "holly-owner" },
  );
  assert.equal(pair.lowId, "04396a0b-3d77-459f-bb03-ed7c7084d036");
  assert.equal(pair.highId, "9cb549f5-52e7-419d-bf41-611c72f97cff");
  assert.equal(pair.lowPayload.userId, "holly-owner");
  assert.equal(pair.highPayload.userId, "elf-uploader");
});

test("frameEchoSidesForViewer keeps elf on mine when user_low_id was swapped", () => {
  const low = { photoId: "04396a0b-3d77-459f-bb03-ed7c7084d036" };
  const high = { photoId: "9cb549f5-52e7-419d-bf41-611c72f97cff" };
  const { mine, theirs } = frameEchoSidesForViewer("elf-uploader", "holly-owner", low, high);
  assert.equal(mine.photoId, "9cb549f5-52e7-419d-bf41-611c72f97cff");
  assert.equal(theirs.photoId, "04396a0b-3d77-459f-bb03-ed7c7084d036");
});