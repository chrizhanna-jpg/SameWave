import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  filterTopics,
  topicAffinity,
  topicDisplayLabel,
  topicFor,
  TOPICS,
} from "../data/topics";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "../../..");

test("Books is an official Topic with type-ahead aliases", () => {
  const books = topicFor("books");
  assert.ok(books);
  assert.equal(books!.label, "Books");
  assert.ok(TOPICS.some((t) => t.id === "books"));
  assert.ok(filterTopics("books").some((t) => t.id === "books"));
  assert.ok(filterTopics("paperback").some((t) => t.id === "books"));
  assert.equal(topicDisplayLabel("books"), "Books");
  assert.equal(topicAffinity("books", "books"), 1);
  assert.equal(topicAffinity("books", "reading"), 0);
});

test("server topic catalog stays aligned with app TOPICS", async () => {
  const { TOPIC_CATALOG, isKnownTopicId } = await import(
    "../../api-server/src/data/topicCatalog.ts"
  );
  const appIds = TOPICS.map((t) => t.id);
  const catalogIds = TOPIC_CATALOG.map((t) => t.id);
  assert.deepEqual(catalogIds, appIds);
  assert.equal(isKnownTopicId("books"), true);
});

test("server theme adjacency knows books near reading", () => {
  const challengeTheme = readFileSync(
    path.join(repoRoot, "artifacts/api-server/src/lib/challengeTheme.ts"),
    "utf8",
  );
  assert.match(challengeTheme, /books:\s*\["reading", "hobbies"\]/);
  assert.match(challengeTheme, /reading:\s*\["books", "hobbies", "work"\]/);
});