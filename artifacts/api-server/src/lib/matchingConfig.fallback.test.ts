/**
 * Fallback-chain tests that do not require a live DB row.
 * When DATABASE_URL points at Neon test branch, optional live checks run.
 */
import assert from "node:assert/strict";
import { test } from "node:test";

import {
  DEFAULT_MATCHING_CONFIG,
  getMatchingConfig,
  matchingConfigPublicBody,
  resetMatchingConfigCacheForTests,
  resolveMatchingConfig,
} from "./matchingConfig";

test("getMatchingConfig without DB row falls back to env then defaults", async () => {
  resetMatchingConfigCacheForTests();
  // Empty env → defaults (table may be empty or missing).
  const resolved = await getMatchingConfig({}, { bypassCache: true });
  assert.deepEqual(matchingConfigPublicBody(resolved), DEFAULT_MATCHING_CONFIG);
  assert.ok(resolved.source === "defaults" || resolved.source === "db" || resolved.source === "env");
});

test("getMatchingConfig respects env when no DB override wins", async () => {
  resetMatchingConfigCacheForTests();
  const env = {
    MATCHING_SHOW_ALL: "false",
    MATCHING_WEIGHT_EMOTION: "11",
  };
  const resolved = await getMatchingConfig(env, { bypassCache: true });
  // If a DB row exists on this DATABASE_URL, source is db and env is ignored —
  // that is correct production behaviour. Assert public shape either way.
  const body = matchingConfigPublicBody(resolved);
  assert.equal(typeof body.showAll, "boolean");
  assert.equal(typeof body.weights.emotion, "number");
  if (resolved.source !== "db") {
    assert.equal(body.showAll, false);
    assert.equal(body.weights.emotion, 11);
    assert.deepEqual(body.weights, {
      ...resolveMatchingConfig(env).weights,
    });
  }
});
