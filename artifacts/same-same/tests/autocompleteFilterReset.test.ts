/**
 * Build 85: Feeling and Topic type-ahead must keep label matches while typing
 * multi-character prefixes, recover on backspace, and reset on clear.
 *
 * Build 84 passed the keyboard row budget into filterEmotions / filterTopics.
 * After "w" the fit hook remeasured a host that included the open list, the
 * budget collapsed to 1, and "wo" / "wond" painted only Surprised (id wonder).
 * Backspacing to "w" stayed stuck until the field was fully cleared.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  BUILD_85_AUTOCOMPLETE_MARKER,
  TYPEAHEAD_MAX_ROWS,
  typeAheadFilterLimit,
  typeAheadListHeight,
  typeAheadRoomBelowField,
  typeAheadRowsThatFit,
  typeAheadVisibleBottom,
} from "../core/typeAheadFit";
import { filterEmotions, SUGGESTION_LIMIT as EMOTION_SUGGESTION_LIMIT } from "../data/emotions";
import {
  filterTopics,
  SOMETHING_ELSE_LABEL,
  SUGGESTION_LIMIT as TOPIC_SUGGESTION_LIMIT,
} from "../data/topics";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

function feelingLabels(query: string, visibleRows: number): string[] {
  return filterEmotions(query, typeAheadFilterLimit(visibleRows, EMOTION_SUGGESTION_LIMIT)).map(
    (e) => e.label,
  );
}

function topicLabels(query: string, visibleRows: number): string[] {
  const presetSlots = Math.max(1, typeAheadFilterLimit(visibleRows, TOPIC_SUGGESTION_LIMIT) - 1);
  return [
    ...filterTopics(query, presetSlots).map((t) => t.label),
    SOMETHING_ELSE_LABEL,
  ];
}

test("Build 85 marker is the autocomplete fix string", () => {
  assert.equal(BUILD_85_AUTOCOMPLETE_MARKER, "samewave-build-85-autocomplete-fix");
});

test("visible row budget never shrinks the Feeling/Topic catalogue fetch", () => {
  assert.equal(typeAheadFilterLimit(1), TYPEAHEAD_MAX_ROWS);
  assert.equal(typeAheadFilterLimit(1, EMOTION_SUGGESTION_LIMIT), EMOTION_SUGGESTION_LIMIT);
  // The Build 84 bug: slicing to a collapsed budget of 1 left only Surprised.
  assert.deepEqual(
    filterEmotions("wo", 1).map((e) => e.label),
    ["Wonder"],
  );
  assert.ok(feelingLabels("wo", 1).includes("Wonder"));
  assert.ok(feelingLabels("wo", 1).length > 1);
});

test("Feeling: w → wo → wond keeps Wonder; backspace to w recovers; clear empties", () => {
  const collapsedBudget = 1;
  const atW = feelingLabels("w", collapsedBudget);
  assert.ok(atW.includes("Wonder"), `w should include Wonder, got ${atW.join(", ")}`);
  assert.ok(atW.includes("Weird"));
  assert.ok(atW.includes("Surprised"));
  assert.ok(atW.length > 1);

  for (const prefix of ["wo", "won", "wond"] as const) {
    const hits = feelingLabels(prefix, collapsedBudget);
    assert.ok(
      hits.includes("Wonder"),
      `${prefix} should keep Wonder, got ${hits.join(", ")}`,
    );
    assert.ok(hits.length > 1, `${prefix} should not collapse to one leftover row`);
  }

  assert.equal(filterEmotions("wonder")[0]?.label, "Wonder");
  assert.ok(filterEmotions("wonder").some((e) => e.label === "Wonder"));
  assert.ok(filterEmotions("wow").some((e) => e.id === "wonder"));
  assert.ok(filterEmotions("awe").some((e) => e.label === "Wonder"));

  const backToW = feelingLabels("w", collapsedBudget);
  assert.deepEqual(backToW, atW);
  assert.ok(backToW.includes("Wonder"));
  assert.deepEqual(filterEmotions(""), []);
});

test("Topic: w → wa → wat keeps By the water; backspace recovers; clear restores browse", () => {
  const collapsedBudget = 1;
  const atW = topicLabels("w", collapsedBudget);
  assert.ok(atW.includes("Walk"), `w should include Walk, got ${atW.join(", ")}`);
  assert.ok(atW.includes("Waiting"));
  assert.ok(atW.length > 2);

  const atWa = topicLabels("wa", collapsedBudget);
  assert.ok(atWa.includes("Walk"), `wa should keep Walk, got ${atWa.join(", ")}`);
  assert.ok(atWa.includes("By the water"));
  assert.ok(atWa.length > 2);

  const atWat = topicLabels("wat", collapsedBudget);
  assert.ok(
    atWat.includes("By the water"),
    `wat should keep By the water, got ${atWat.join(", ")}`,
  );
  assert.ok(atWat.length > 1, "wat should not collapse to one leftover row");

  assert.equal(filterTopics("water")[0]?.label, "By the water");
  assert.ok(filterTopics("watch").some((t) => t.id === "time"));

  const backToW = topicLabels("w", collapsedBudget);
  assert.deepEqual(backToW, atW);
  assert.ok(filterTopics("").length > 0);
});

test("measuring the input (not the open list) keeps a multi-row budget", () => {
  const windowHeight = 800;
  const keyboardHeight = 300;
  const visibleBottom = typeAheadVisibleBottom(windowHeight, keyboardHeight, 34);
  const inputY = 200;
  const inputH = 48;
  const roomBelowInput = typeAheadRoomBelowField(visibleBottom, inputY, inputH);
  const rowsFromInput = typeAheadRowsThatFit(roomBelowInput, TYPEAHEAD_MAX_ROWS);
  assert.ok(rowsFromInput >= 3, `input-only room should fit several rows, got ${rowsFromInput}`);

  const listH = typeAheadListHeight(4);
  const roomIfListIncluded = typeAheadRoomBelowField(
    visibleBottom,
    inputY,
    inputH + listH,
  );
  const rowsIfListIncluded = typeAheadRowsThatFit(roomIfListIncluded, TYPEAHEAD_MAX_ROWS);
  assert.ok(
    rowsIfListIncluded < rowsFromInput,
    "including the open list in the measure host is what collapsed the budget",
  );
});

test("Feeling and Topic pickers fetch the catalogue cap and measure the input only", () => {
  const feeling = readFileSync(path.join(root, "components/TypeAheadPicker.tsx"), "utf8");
  const topic = readFileSync(path.join(root, "components/TopicPicker.tsx"), "utf8");
  const fit = readFileSync(path.join(root, "hooks/useTypeAheadFit.ts"), "utf8");
  const compose = readFileSync(path.join(root, "components/ComposeRipple.tsx"), "utf8");

  assert.match(feeling, /typeAheadFilterLimit\(maxRows\)/);
  assert.match(feeling, /filter\(trimmed, filterLimit\)/);
  assert.doesNotMatch(feeling, /filter\(trimmed, maxRows\)/);
  assert.match(feeling, /Measure the input only/);

  assert.match(topic, /typeAheadFilterLimit\(maxRows, SUGGESTION_LIMIT\)/);
  assert.match(topic, /filterTopics\(trimmedQuery,\s*presetSlots\)/);
  assert.doesNotMatch(topic, /Math\.max\(1,\s*maxRows\s*-\s*1\)/);

  assert.match(fit, /typeAheadRoomBelowField/);
  assert.match(fit, /scrollBeforeActive/);
  assert.match(fit, /Send a ripple/);

  assert.match(compose, /BUILD_85_AUTOCOMPLETE_MARKER/);
  assert.match(readFileSync(path.join(root, "core/typeAheadFit.ts"), "utf8"), /samewave-build-85-autocomplete-fix/);
});
