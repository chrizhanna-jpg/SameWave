import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { humanizePresetId } from "../core/presetLabel";
import {
  allEmotions,
  applyExtraEmotions,
  emotionAffinity,
  emotionDisplayLabel,
  emotionFor,
  filterEmotions,
  resetExtraEmotionsForTests,
} from "../data/emotions";
import {
  allTopics,
  applyExtraTopics,
  filterTopics,
  resetExtraTopicsForTests,
  topicDisplayLabel,
  topicFor,
} from "../data/topics";
import { dailyTopicPool } from "../core/dailyTopic";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

test("humanizePresetId title-cases unknown ids", () => {
  assert.equal(humanizePresetId("newborn"), "Newborn");
  assert.equal(humanizePresetId("delighted"), "Delighted");
  assert.equal(humanizePresetId(null), null);
  assert.equal(humanizePresetId(""), null);
});

test("topicDisplayLabel falls back for unknown ids (build 57 style)", () => {
  resetExtraTopicsForTests();
  assert.equal(topicDisplayLabel("coffee"), "Coffee & tea");
  assert.equal(topicDisplayLabel("newborn"), "Newborn");
  assert.equal(emotionDisplayLabel("nope"), "Nope");
  // Built-in Weird uses the catalog label; unknown ids stay title-cased.
  assert.equal(emotionDisplayLabel("weird"), "Weird");
  assert.equal(humanizePresetId("weird"), "Weird");
});

test("applyExtraTopics merges without replacing built-ins", () => {
  resetExtraTopicsForTests();
  applyExtraTopics([
    { id: "newborn", label: "Newborn", description: "First days", aliases: ["baby newborn"] },
    { id: "coffee", label: "Should not win", description: "x", aliases: [] },
    { id: "BAD", label: "Bad", description: "", aliases: [] },
    { id: "newborn", label: "Dup", description: "", aliases: [] },
    null,
  ]);
  assert.equal(topicFor("coffee")?.label, "Coffee & tea");
  assert.equal(topicFor("newborn")?.label, "Newborn");
  assert.ok(allTopics().some((t) => t.id === "newborn"));
  assert.ok(filterTopics("newborn").some((t) => t.id === "newborn"));
  assert.ok(dailyTopicPool().some((t) => t.id === "newborn"));
  resetExtraTopicsForTests();
  assert.equal(topicFor("newborn"), null);
});

test("applyExtraEmotions merges related affinity", () => {
  resetExtraEmotionsForTests();
  applyExtraEmotions([
    {
      id: "delighted",
      label: "Delighted",
      description: "Quiet delight",
      aliases: ["delight"],
      related: ["joy", "overjoyed"],
    },
  ]);
  assert.equal(emotionFor("delighted")?.label, "Delighted");
  assert.equal(emotionAffinity("delighted", "joy"), 0.45);
  assert.equal(emotionAffinity("joy", "delighted"), 0.45);
  assert.ok(allEmotions().some((e) => e.id === "delighted"));
  assert.ok(filterEmotions("delight").some((e) => e.id === "delighted"));
  resetExtraEmotionsForTests();
});

test("startup fetches /api/config/catalog with short timeout", () => {
  const client = readFileSync(path.join(root, "core/presetCatalogClient.ts"), "utf8");
  assert.match(client, /\/api\/config\/catalog/);
  assert.match(client, /FETCH_MS\s*=\s*2500/);
  assert.match(client, /applyExtraTopics/);
  assert.match(client, /applyExtraEmotions/);

  const layout = readFileSync(path.join(root, "app/_layout.tsx"), "utf8");
  assert.match(layout, /hydratePresetCatalogFromCache/);
  assert.match(layout, /fetchPresetCatalog/);

  const photoMeta = readFileSync(path.join(root, "core/photoMeta.ts"), "utf8");
  assert.match(photoMeta, /topicDisplayLabel/);
  assert.match(photoMeta, /emotionDisplayLabel/);
});
