import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  buildPromoteAliases,
  catalogTopicIdFromLabel,
  normalizePromoteAliasList,
  normalizeSuggestionWord,
} from "./topicSuggestionWord";

const here = path.dirname(fileURLToPath(import.meta.url));
const apiServerRoot = existsSync(path.join(here, "../../package.json"))
  ? path.resolve(here, "../..")
  : path.resolve(here, "..");
const apiRoutes = (...parts: string[]) =>
  path.join(apiServerRoot, "src", "routes", ...parts);

test("normalizeSuggestionWord strips s: prefix and your/a/an/the", () => {
  assert.equal(normalizeSuggestionWord("s:Newborn baby"), "newborn baby");
  assert.equal(normalizeSuggestionWord("Your shoes"), "shoes");
});

test("buildPromoteAliases merges extras and keeps original when label edited", () => {
  const merged = buildPromoteAliases(
    "animaton",
    "Animation",
    ["TV", "cartoon", "tv"],
  );
  assert.deepEqual(merged, ["TV", "cartoon", "animaton"]);
});

test("buildPromoteAliases does not duplicate promoted label or original when unchanged", () => {
  const same = buildPromoteAliases("Pets", "Pets", ["dogs", "Pets"]);
  assert.deepEqual(same, ["dogs"]);
});

test("normalizePromoteAliasList trims and dedupes case-insensitively", () => {
  assert.deepEqual(
    normalizePromoteAliasList([" TV ", "cartoon", "tv", "", 3, "Cartoon"]),
    ["TV", "cartoon"],
  );
});

test("catalogTopicIdFromLabel produces valid extra topic ids", () => {
  const id = catalogTopicIdFromLabel("Sunday Cartoon");
  assert.match(id, /^[a-z][a-z0-9]+$/);
  assert.ok(id.length >= 2);
});

test("moderation dashboard uses escaped suggestion labels not JSON in attributes", () => {
  const page = readFileSync(apiRoutes("moderationPage.ts"), "utf8");
  assert.doesNotMatch(page, /data-promote=\s*'\s*\+ raw/);
  assert.doesNotMatch(page, /JSON\.parse\(btn\.getAttribute\("data-promote"\)\)/);
  assert.match(page, /data-suggestion-label="/);
  assert.match(page, /suggestion-aliases/);
  assert.match(page, /Related words, comma-separated/);
  assert.match(page, /body\.aliases = aliases/);
  assert.match(page, /dedupeAliases\(splitCsv/);
});

test("catalog promote route accepts aliases for topic suggestions", () => {
  const catalog = readFileSync(apiRoutes("catalog.ts"), "utf8");
  assert.match(catalog, /normalizePromoteAliasList\(body\.aliases\)/);
  assert.match(catalog, /aliases,/);
  assert.match(catalog, /promoteTopicSuggestion\(/);
});