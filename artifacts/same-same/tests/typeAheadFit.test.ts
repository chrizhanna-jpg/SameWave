import assert from "node:assert/strict";
import { test } from "node:test";

import {
  TYPEAHEAD_MAX_ROWS,
  TYPEAHEAD_MIN_ROWS,
  TYPEAHEAD_ROW_HEIGHT,
  typeAheadListHeight,
  typeAheadRowsThatFit,
} from "../core/typeAheadFit";

test("type-ahead row budget never exceeds the preferred cap", () => {
  assert.equal(typeAheadRowsThatFit(2000, TYPEAHEAD_MAX_ROWS), TYPEAHEAD_MAX_ROWS);
});

test("type-ahead row budget shrinks when the keyboard leaves little room", () => {
  const forFour = TYPEAHEAD_ROW_HEIGHT * 4 + 16;
  assert.equal(typeAheadRowsThatFit(forFour, TYPEAHEAD_MAX_ROWS), 4);
  const tiny = TYPEAHEAD_ROW_HEIGHT * 2;
  assert.equal(typeAheadRowsThatFit(tiny, TYPEAHEAD_MAX_ROWS), TYPEAHEAD_MIN_ROWS);
});

test("type-ahead list height matches row math", () => {
  assert.equal(typeAheadListHeight(0), 0);
  assert.ok(typeAheadListHeight(6) > typeAheadListHeight(4));
});

test("list above keyboard: row budget uses room between field and keyboard", () => {
  // Simulate: window 800, keyboard 300, field bottom at 420 → ~74px room
  // → clamp to MIN_ROWS so the panel still fits after scroll compensation.
  const windowHeight = 800;
  const keyboardHeight = 300;
  const fieldBottom = 420;
  const inputGap = 8;
  const visibleBottom = windowHeight - keyboardHeight;
  const roomBelow = Math.max(0, visibleBottom - fieldBottom - inputGap);
  assert.ok(roomBelow < TYPEAHEAD_ROW_HEIGHT * 3);
  const rows = typeAheadRowsThatFit(roomBelow, TYPEAHEAD_MAX_ROWS);
  assert.equal(rows, TYPEAHEAD_MIN_ROWS);
  // After scroll adds ~overflow room, more rows can fit.
  const afterScroll = typeAheadRowsThatFit(roomBelow + 200, TYPEAHEAD_MAX_ROWS);
  assert.ok(afterScroll > rows);
  assert.ok(typeAheadListHeight(afterScroll) > typeAheadListHeight(rows));
});
