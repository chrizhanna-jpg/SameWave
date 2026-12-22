import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  TYPEAHEAD_KEYBOARD_GAP,
  TYPEAHEAD_LIST_MARGIN_TOP,
  TYPEAHEAD_MAX_ROWS,
  TYPEAHEAD_ROW_HEIGHT,
  typeAheadFilterLimit,
  typeAheadListHeight,
  typeAheadRoomBelowField,
  typeAheadRowsThatFit,
  typeAheadVisibleBottom,
} from "../core/typeAheadFit";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

test("type-ahead row budget never exceeds the preferred cap", () => {
  assert.equal(typeAheadRowsThatFit(2000, TYPEAHEAD_MAX_ROWS), TYPEAHEAD_MAX_ROWS);
});

test("type-ahead row budget shrinks when the keyboard leaves little room", () => {
  const forFour = TYPEAHEAD_ROW_HEIGHT * 4 + 16;
  assert.equal(typeAheadRowsThatFit(forFour, TYPEAHEAD_MAX_ROWS), 4);
  const tiny = TYPEAHEAD_ROW_HEIGHT * 2;
  // Must not force MIN_ROWS past the keyboard — at most what fits (clamped ≥1).
  assert.ok(typeAheadRowsThatFit(tiny, TYPEAHEAD_MAX_ROWS) <= 2);
  assert.ok(typeAheadRowsThatFit(tiny, TYPEAHEAD_MAX_ROWS) >= 1);
});

test("type-ahead list height matches row math", () => {
  assert.equal(typeAheadListHeight(0), 0);
  assert.ok(typeAheadListHeight(6) > typeAheadListHeight(4));
});

test("visible bottom clears the keyboard by a small gap (no magic phone height)", () => {
  const windowHeight = 800;
  const keyboardHeight = 300;
  const safeBottom = 34;
  const withKeyboard = typeAheadVisibleBottom(windowHeight, keyboardHeight, safeBottom);
  assert.equal(withKeyboard, windowHeight - keyboardHeight - TYPEAHEAD_KEYBOARD_GAP);
  // Keyboard up: safe-area is not double-subtracted.
  assert.ok(withKeyboard > windowHeight - keyboardHeight - safeBottom - TYPEAHEAD_KEYBOARD_GAP);
  const closed = typeAheadVisibleBottom(windowHeight, 0, safeBottom);
  assert.equal(closed, windowHeight - safeBottom);
});

test("list above keyboard: row budget uses room between field and keyboard", () => {
  const windowHeight = 800;
  const keyboardHeight = 300;
  const fieldBottom = 420;
  const inputGap = TYPEAHEAD_LIST_MARGIN_TOP;
  const visibleBottom = typeAheadVisibleBottom(windowHeight, keyboardHeight, 34);
  const roomBelow = Math.max(0, visibleBottom - fieldBottom - inputGap);
  assert.ok(roomBelow < TYPEAHEAD_ROW_HEIGHT * 3);
  const rows = typeAheadRowsThatFit(roomBelow, TYPEAHEAD_MAX_ROWS);
  assert.ok(rows >= 1);
  assert.ok(typeAheadListHeight(rows) <= roomBelow + TYPEAHEAD_ROW_HEIGHT);
  const afterScroll = typeAheadRowsThatFit(roomBelow + 200, TYPEAHEAD_MAX_ROWS);
  assert.ok(afterScroll > rows);
});

test("catalogue fetch ignores a collapsed visible-row budget", () => {
  assert.equal(typeAheadFilterLimit(1), TYPEAHEAD_MAX_ROWS);
  const room = typeAheadRoomBelowField(490, 360, 48);
  assert.ok(room > 0);
});

test("TypeAheadList always applies maxHeight; fit hook uses keyboard events", () => {
  const list = readFileSync(path.join(root, "components/TypeAheadList.tsx"), "utf8");
  assert.match(list, /maxHeight != null \? \{ maxHeight \}/);
  assert.doesNotMatch(list, /needsScroll \? \{ maxHeight \}/);
  const fit = readFileSync(path.join(root, "hooks/useTypeAheadFit.ts"), "utf8");
  assert.match(fit, /typeAheadVisibleBottom/);
  assert.match(fit, /keyboardWillShow|keyboardDidShow/);
  assert.match(fit, /TYPEAHEAD_LIST_MARGIN_TOP/);
});
