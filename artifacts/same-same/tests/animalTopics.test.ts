import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  DEFAULT_RELATED_TOPIC_FACTOR,
  filterTopics,
  TOPIC_ADJACENCY,
  topicAffinity,
  topicDisplayLabel,
  topicFor,
  TOPICS,
} from "../data/topics";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "../../..");

const ANIMAL_IDS = ["birds", "dogs", "cats", "rabbits", "fish", "horses"] as const;

test("animal Topics exist with keyword aliases", () => {
  for (const id of ANIMAL_IDS) {
    assert.ok(topicFor(id), id);
    assert.ok(TOPICS.some((t) => t.id === id));
  }
  assert.equal(topicDisplayLabel("dogs"), "Dogs");
  assert.ok(filterTopics("puppy").some((t) => t.id === "dogs"));
  assert.ok(filterTopics("kitten").some((t) => t.id === "cats"));
  assert.ok(filterTopics("robin").some((t) => t.id === "birds"));
  assert.ok(filterTopics("garden bird").some((t) => t.id === "birds"));
  assert.ok(filterTopics("bunny").some((t) => t.id === "rabbits"));
  assert.ok(filterTopics("goldfish").some((t) => t.id === "fish"));
  assert.ok(filterTopics("pony").some((t) => t.id === "horses"));
});

test("pets is adjacent to species Topics on the client", () => {
  assert.ok(TOPIC_ADJACENCY.pets?.includes("dogs"));
  assert.equal(topicAffinity("dogs", "dogs"), 1);
  assert.equal(topicAffinity("dogs", "pets"), DEFAULT_RELATED_TOPIC_FACTOR);
  assert.equal(topicAffinity("cats", "pets"), DEFAULT_RELATED_TOPIC_FACTOR);
  assert.equal(topicAffinity("birds", "nature"), DEFAULT_RELATED_TOPIC_FACTOR);
  assert.equal(topicAffinity("dogs", "birds"), 0);
});

test("server catalog lists every animal Topic id", async () => {
  const { TOPIC_CATALOG, isKnownTopicId } = await import(
    "../../api-server/src/data/topicCatalog.ts"
  );
  assert.deepEqual(
    TOPIC_CATALOG.map((t) => t.id),
    TOPICS.map((t) => t.id),
  );
  for (const id of ANIMAL_IDS) {
    assert.equal(isKnownTopicId(id), true);
  }
});

test("server theme adjacency wires pets and nature to species", () => {
  const challengeTheme = readFileSync(
    path.join(repoRoot, "artifacts/api-server/src/lib/challengeTheme.ts"),
    "utf8",
  );
  assert.match(challengeTheme, /pets:\s*\[[\s\S]*?"dogs"/);
  assert.match(challengeTheme, /dogs:\s*\["pets"/);
  assert.match(challengeTheme, /cats:\s*\["pets"/);
  assert.match(challengeTheme, /birds:\s*\[[\s\S]*?"nature"/);
  assert.match(challengeTheme, /nature:\s*\[[\s\S]*?"birds"/);
});