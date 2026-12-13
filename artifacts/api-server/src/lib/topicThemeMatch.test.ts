import assert from "node:assert/strict";
import { test } from "node:test";

import {
  resolveTopicThemeId,
  topicAdjacentIds,
  topicExactMatchVariants,
} from "./topicThemeMatch";

test("resolveTopicThemeId prefers catalog ids over legacy challenges", () => {
  assert.equal(resolveTopicThemeId("christmas_holidays"), "christmas_holidays");
  assert.equal(resolveTopicThemeId("christmas"), "christmas_holidays");
  assert.equal(resolveTopicThemeId("xmas"), "christmas_holidays");
  assert.equal(resolveTopicThemeId("Christmas & holidays"), "christmas_holidays");
  assert.equal(resolveTopicThemeId("holiday"), "holiday");
  assert.equal(resolveTopicThemeId("hands"), "hands");
});

test("topicExactMatchVariants includes label and festive aliases", () => {
  const variants = new Set(topicExactMatchVariants("christmas_holidays"));
  assert.ok(variants.has("christmas_holidays"));
  assert.ok(variants.has("christmas & holidays"));
  assert.ok(variants.has("christmas"));
  assert.ok(variants.has("xmas"));
});

test("topicAdjacentIds links christmas_holidays to celebration", () => {
  const adj = topicAdjacentIds("christmas_holidays");
  assert.ok(adj.includes("celebration"));
  assert.ok(!adj.includes("holiday"));
});

test("candidates route uses topic catalog resolver", async () => {
  const photosRoute = await import("node:fs/promises").then((fs) =>
    fs.readFile(new URL("../routes/photos.ts", import.meta.url), "utf8"),
  );
  assert.match(photosRoute, /resolveTopicThemeId/);
  assert.match(photosRoute, /topicExactMatchVariants/);
  assert.match(photosRoute, /topicAdjacentIds/);
});