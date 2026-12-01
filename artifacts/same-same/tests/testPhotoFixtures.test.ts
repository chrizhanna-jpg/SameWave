import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

import {
  FIXTURE_PAIRS,
  TEST_PHOTO_META,
  bonusesForPair,
} from "../assets/test-photos/fixtures";
import { PREVIEW_OFFER_SPECS } from "../core/sampleOffers";
import { testPhotosBuildEnabled } from "../core/testPhotos";

test("fixture table covers fourteen sample photos with time and place", () => {
  assert.equal(TEST_PHOTO_META.length, 14);
  const files = new Set<string>();
  for (const meta of TEST_PHOTO_META) {
    assert.ok(meta.id.startsWith("test_sample_"));
    assert.ok(Date.parse(meta.takenAt));
    assert.ok(meta.countryCode.length === 2);
    assert.ok(Number.isFinite(meta.lat) && Number.isFinite(meta.lng));
    assert.ok(!files.has(meta.file), `duplicate file ${meta.file}`);
    files.add(meta.file);
  }
});

test("every preview sample offer side carries a capture country", () => {
  const byId = new Map(TEST_PHOTO_META.map((meta) => [meta.id, meta]));
  for (const spec of PREVIEW_OFFER_SPECS) {
    const mine = byId.get(spec.minePhotoId);
    const theirs = byId.get(spec.theirPhotoId);
    assert.ok(mine, `missing mine fixture ${spec.minePhotoId}`);
    assert.ok(theirs, `missing theirs fixture ${spec.theirPhotoId}`);
    assert.equal(mine!.countryCode.length, 2, `${spec.id} mine capture country`);
    assert.equal(theirs!.countryCode.length, 2, `${spec.id} theirs capture country`);
    assert.equal(spec.theirCountryCode.length, 2, `${spec.id} theirCountryCode`);
  }
});

test("each fixture pair produces the expected matchBonuses case", () => {
  const seen = new Set<string>();
  for (const pair of FIXTURE_PAIRS) {
    seen.add(pair.caseId);
    const b = bonusesForPair(pair);
    assert.equal(
      b.strongestTime,
      pair.expect.strongestTime,
      `${pair.caseId} strongestTime`,
    );
    assert.equal(
      b.strongestPlace,
      pair.expect.strongestPlace,
      `${pair.caseId} strongestPlace`,
    );
    assert.equal(b.headline, pair.expect.headline, `${pair.caseId} headline`);
  }
  for (const id of [
    "same_minute",
    "same_hour",
    "same_day",
    "same_week",
    "same_month",
    "same_country",
    "same_continent",
    "no_match",
  ]) {
    assert.ok(seen.has(id), `missing case ${id}`);
  }
});

test("production build gate defaults off in unit tests", () => {
  // node:test does not set EXPO_PUBLIC_TEST_PHOTOS — must stay false.
  if (process.env.EXPO_PUBLIC_TEST_PHOTOS !== "1") {
    assert.equal(testPhotosBuildEnabled(), false);
  }
});

test("JPEG files exist for every fixture meta entry", () => {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..");
  for (const meta of TEST_PHOTO_META) {
    const path = join(root, "assets/test-photos", meta.file);
    assert.ok(existsSync(path), `missing ${meta.file}`);
  }
});
