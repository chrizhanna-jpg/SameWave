/**
 * Chris: Topic picker browse list is home & garden (and recent kitchen/home asks).
 * Must appear via filterTopics("") — the in-app empty-query list — not only Daily.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { HOUSE_GARDEN_DAILY_IDS, dailyTopicPool } from "../core/dailyTopic";
import {
  HOUSE_GARDEN_TOPIC_IDS,
  POPULAR_TOPICS,
  TOPICS,
  filterTopics,
  topicFor,
} from "../data/topics";

const here = path.dirname(fileURLToPath(import.meta.url));

test("house/garden head is fourteen and shared with Daily", () => {
  assert.equal(HOUSE_GARDEN_TOPIC_IDS.length, 14);
  assert.deepEqual([...HOUSE_GARDEN_TOPIC_IDS], [...HOUSE_GARDEN_DAILY_IDS]);
  assert.deepEqual(
    dailyTopicPool()
      .slice(0, 14)
      .map((t) => t.id),
    [...HOUSE_GARDEN_TOPIC_IDS],
  );
});

test("empty Topic filter returns every popular home/garden id with labels", () => {
  const browse = filterTopics("", POPULAR_TOPICS.length);
  assert.ok(browse.length >= 14);
  assert.deepEqual(
    browse.map((t) => t.id),
    [...POPULAR_TOPICS],
  );
  for (const id of HOUSE_GARDEN_TOPIC_IDS) {
    assert.ok(browse.some((t) => t.id === id), `missing ${id} in browse`);
  }
  for (const id of ["lamp", "time", "drinks", "cocktails", "home", "garden", "plants", "furniture"]) {
    assert.ok(browse.some((t) => t.id === id), `missing ${id} in browse`);
    assert.ok(topicFor(id), `${id} must exist in TOPICS`);
  }
  // Visible labels Chris expects
  assert.equal(topicFor("lamp")?.label, "Lamp");
  assert.equal(topicFor("time")?.label, "Time");
  assert.equal(topicFor("drinks")?.label, "Drinks");
  assert.equal(topicFor("cocktails")?.label, "Cocktails");
});

test("TopicPicker reserves the last visible row for Something else when typing", () => {
  const picker = readFileSync(path.join(here, "../components/TopicPicker.tsx"), "utf8");
  assert.match(picker, /SOMETHING_ELSE_ID/);
  assert.match(picker, /presetSlots/);
  assert.match(picker, /filterTopics\(trimmedQuery,\s*presetSlots\)/);
  // Focus alone must not open the list.
  assert.match(picker, /trimmedQuery\.length\s*>\s*0/);
  // Must not dump the entire popular catalog into a keyboard-height panel.
  assert.doesNotMatch(picker, /filterTopics\("", POPULAR_TOPICS\.length\)/);
  const list = readFileSync(path.join(here, "../components/TypeAheadList.tsx"), "utf8");
  assert.match(list, /ScrollView/);
  assert.match(list, /maxHeight/);
  const typeAhead = readFileSync(path.join(here, "../components/TypeAheadPicker.tsx"), "utf8");
  assert.match(typeAhead, /searching/);
  assert.match(typeAhead, /matches\.length > 0/);
});

test("typing still reaches non-browse Topics", () => {
  assert.ok(TOPICS.some((t) => t.id === "beach"));
  assert.ok(filterTopics("beach").some((t) => t.id === "beach"));
  assert.ok(filterTopics("family").some((t) => t.id === "family"));
});
