/**
 * Build 83: Planet footer country count uses both Wave endpoints.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  countriesReachedFromWaves,
  PLANET_COUNTRY_BOTH_ENDS_MARKER,
} from "../core/planetCountriesReached";
import type { Wave } from "../core/types";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

function side(countryCode: string) {
  return {
    photoId: `photo-${countryCode}`,
    uri: null,
    countryCode,
    takenAt: "2026-11-20T12:00:00.000Z",
  };
}

function wave(id: string, mineCc: string, theirsCc: string): Wave {
  return {
    id,
    formedAt: "2026-11-20T12:00:00.000Z",
    mine: side(mineCc),
    theirs: side(theirsCc),
  };
}

/** Same mutual Wave as API returns to viewer A vs viewer B (mine/theirs flipped). */
const sharedMutualA = wave("mutual-1", "US", "MX");
const sharedMutualB = wave("mutual-1", "MX", "US");

/** Wave where neither viewer participates — API orientation arbitrary per account. */
const globalOnlyA = wave("global-1", "BR", "AR");
const globalOnlyB = wave("global-1", "AR", "BR");

test("PLANET_COUNTRY_BOTH_ENDS marker wired on map tab", () => {
  assert.equal(
    PLANET_COUNTRY_BOTH_ENDS_MARKER,
    "samewave-build-83-planet-country-both-ends",
  );
  const mapTab = readFileSync(path.join(root, "app/(tabs)/map.tsx"), "utf8");
  assert.match(mapTab, /countriesReachedFromWaves/);
  assert.match(mapTab, /PLANET_COUNTRY_BOTH_ENDS_MARKER/);
  const core = readFileSync(path.join(root, "core/planetCountriesReached.ts"), "utf8");
  assert.match(core, /wave\.mine/);
  assert.match(core, /wave\.theirs/);
});

test("same All-waves list yields identical country count for two viewers", () => {
  const viewerAList = [sharedMutualA, globalOnlyA];
  const viewerBList = [sharedMutualB, globalOnlyB];
  const countA = countriesReachedFromWaves(viewerAList);
  const countB = countriesReachedFromWaves(viewerBList);
  assert.equal(countA, countB);
  assert.equal(countA, 4);
  assert.equal(countB, 4);
});

test("counts both ends so low-id side countries are not dropped", () => {
  const onlyTheirsOldBehaviorWouldMissMine = wave("w", "JP", "FR");
  const flipped = wave("w", "FR", "JP");
  assert.equal(countriesReachedFromWaves([onlyTheirsOldBehaviorWouldMissMine]), 2);
  assert.equal(countriesReachedFromWaves([flipped]), 2);
});