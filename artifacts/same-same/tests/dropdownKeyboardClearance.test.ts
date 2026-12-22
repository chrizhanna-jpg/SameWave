/**
 * Build 92: Feeling / Topic suggestion dropdowns must keep 4–5 rows visible
 * above the Android keyboard. Build 87 lifted the field, but extraBelow was
 * sized from a collapsed 1-row fit, so the list stayed clipped to one row.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  BUILD_92_DROPDOWN_SUGGESTIONS_MARKER,
  TYPEAHEAD_DROPDOWN_MIN_HEIGHT,
  TYPEAHEAD_FOCUS_CLEARANCE,
  TYPEAHEAD_LIST_MARGIN_TOP,
  TYPEAHEAD_MAX_ROWS,
  TYPEAHEAD_MIN_VISIBLE_ROWS,
  TYPEAHEAD_ROW_HEIGHT,
  typeAheadDropdownReserveHeight,
  typeAheadKeyboardOpenScrollPad,
  typeAheadKeyboardOverlap,
  typeAheadListHeight,
  typeAheadNextScrollY,
  typeAheadReservedExtraBelow,
  typeAheadRoomBelowField,
  typeAheadRowsThatFit,
  typeAheadScrollDeltaToClearKeyboard,
  typeAheadVisibleBottom,
} from "../core/typeAheadFit";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

/** Galaxy S25-class portrait sizes with a ~300px soft keyboard. */
const PHONES = [
  { name: "S25 compact", windowHeight: 780, keyboardHeight: 300, safeBottom: 34 },
  { name: "S25 tall", windowHeight: 915, keyboardHeight: 300, safeBottom: 34 },
] as const;

const FIELD_H = 48;

test("Build 92 marker is the dropdown suggestions string", () => {
  assert.equal(
    BUILD_92_DROPDOWN_SUGGESTIONS_MARKER,
    "samewave-build-92-dropdown-suggestions",
  );
});

test("dropdown maxHeight for 4–5 rows is at least ~180–220px", () => {
  assert.ok(TYPEAHEAD_MIN_VISIBLE_ROWS >= 4);
  assert.ok(TYPEAHEAD_MIN_VISIBLE_ROWS <= 5);
  assert.ok(TYPEAHEAD_DROPDOWN_MIN_HEIGHT >= 180);
  assert.ok(TYPEAHEAD_DROPDOWN_MIN_HEIGHT <= 220);
  const four = typeAheadListHeight(4);
  const five = typeAheadListHeight(TYPEAHEAD_MIN_VISIBLE_ROWS);
  assert.ok(four >= 180, `4-row list height ${four} should be >= 180`);
  assert.ok(five >= TYPEAHEAD_DROPDOWN_MIN_HEIGHT);
  assert.ok(five > four);
  assert.equal(TYPEAHEAD_ROW_HEIGHT, 48);
});

test("keyboard-open reserve keeps 4–5 rows instead of a collapsed 1-row fit", () => {
  const collapsedFit = typeAheadListHeight(1) + TYPEAHEAD_LIST_MARGIN_TOP;
  const reserved = typeAheadReservedExtraBelow({
    keyboardOpen: true,
    active: true,
    listActive: true,
    fittedListHeight: collapsedFit,
  });
  assert.ok(
    reserved >= typeAheadDropdownReserveHeight(),
    "typing must reserve a multi-row dropdown, not the 1-row fitted height",
  );
  const rows = typeAheadRowsThatFit(
    reserved - TYPEAHEAD_LIST_MARGIN_TOP,
    TYPEAHEAD_MAX_ROWS,
  );
  assert.ok(rows >= 4, `reserved room should fit 4–5 rows, got ${rows}`);
  assert.ok(rows <= TYPEAHEAD_MAX_ROWS);

  const focusOnly = typeAheadReservedExtraBelow({
    keyboardOpen: true,
    active: true,
    listActive: false,
    fittedListHeight: 0,
  });
  assert.equal(focusOnly, typeAheadDropdownReserveHeight());
});

test("S25-class keyboard: reserved scroll leaves room for 4–5 suggestions", () => {
  for (const phone of PHONES) {
    const visibleBottom = typeAheadVisibleBottom(
      phone.windowHeight,
      phone.keyboardHeight,
      phone.safeBottom,
    );
    // Field sits just above the keyboard — Build 91 showed a single suggestion.
    const fieldY = visibleBottom - FIELD_H - 8;
    const roomBefore = typeAheadRoomBelowField(visibleBottom, fieldY, FIELD_H);
    const rowsBefore = typeAheadRowsThatFit(roomBefore, TYPEAHEAD_MAX_ROWS);
    assert.ok(
      roomBefore < TYPEAHEAD_DROPDOWN_MIN_HEIGHT,
      `${phone.name}: cramped field only has ${roomBefore}px under it before scroll`,
    );
    assert.ok(rowsBefore >= 1);

    const extraBelow = typeAheadReservedExtraBelow({
      keyboardOpen: true,
      active: true,
      listActive: true,
      fittedListHeight: typeAheadListHeight(rowsBefore) + TYPEAHEAD_LIST_MARGIN_TOP,
    });
    const delta = typeAheadScrollDeltaToClearKeyboard({
      fieldY,
      fieldHeight: FIELD_H,
      visibleBottom,
      clearance: TYPEAHEAD_FOCUS_CLEARANCE,
      extraBelow,
    });
    assert.ok(delta > 0, `${phone.name}: must scroll the field up for the dropdown`);
    const nextY = typeAheadNextScrollY(0, delta);
    const fieldYAfter = fieldY - nextY;
    const roomAfter = typeAheadRoomBelowField(visibleBottom, fieldYAfter, FIELD_H);
    const rowsAfter = typeAheadRowsThatFit(roomAfter, TYPEAHEAD_MAX_ROWS);
    assert.ok(
      rowsAfter >= 4,
      `${phone.name}: after reserved scroll expected 4–5 rows, got ${rowsAfter}`,
    );
    assert.ok(typeAheadListHeight(Math.min(rowsAfter, 5)) >= 180);
    const listBottom =
      fieldYAfter + FIELD_H + TYPEAHEAD_LIST_MARGIN_TOP + typeAheadListHeight(4);
    assert.ok(
      listBottom <= visibleBottom + TYPEAHEAD_ROW_HEIGHT,
      `${phone.name}: four suggestion rows should sit in the reserved band`,
    );
  }
});

test("keyboard-open ScrollView pad is large enough to scroll the field up", () => {
  for (const phone of PHONES) {
    const pad = typeAheadKeyboardOpenScrollPad(phone.keyboardHeight);
    assert.ok(
      pad >= phone.keyboardHeight + TYPEAHEAD_DROPDOWN_MIN_HEIGHT,
      `${phone.name}: pad ${pad} must cover keyboard + dropdown clearance`,
    );
    // Without extra pad, a short remainder under Topic cannot absorb the lift.
    const contentBelowField = 96;
    assert.ok(
      contentBelowField + pad > typeAheadDropdownReserveHeight() + FIELD_H,
      `${phone.name}: pad must let Topic scroll past the old content end`,
    );
  }
  assert.equal(typeAheadKeyboardOpenScrollPad(0), 0);
});

test("adjustResize overlap does not double-subtract the keyboard", () => {
  const before = 915;
  const keyboard = 300;
  const resized = before - keyboard;
  assert.equal(typeAheadKeyboardOverlap(resized, keyboard, before), 0);
  const overlay = typeAheadKeyboardOverlap(before, keyboard, before);
  assert.equal(overlay, keyboard);
  const visibleResized = typeAheadVisibleBottom(resized, 0, 34);
  const visibleIfDoubled = typeAheadVisibleBottom(resized, keyboard, 34);
  assert.ok(
    visibleResized > visibleIfDoubled,
    "using full keyboard height after resize is what clipped the dropdown",
  );
});

test("Compose, fit hook, and pickers wire Build 92 dropdown clearance", () => {
  const compose = readFileSync(path.join(root, "components/ComposeRipple.tsx"), "utf8");
  const fit = readFileSync(path.join(root, "hooks/useTypeAheadFit.ts"), "utf8");
  const feeling = readFileSync(path.join(root, "components/TypeAheadPicker.tsx"), "utf8");
  const topic = readFileSync(path.join(root, "components/TopicPicker.tsx"), "utf8");
  const list = readFileSync(path.join(root, "components/TypeAheadList.tsx"), "utf8");
  const core = readFileSync(path.join(root, "core/typeAheadFit.ts"), "utf8");

  assert.match(compose, /BUILD_92_DROPDOWN_SUGGESTIONS_MARKER/);
  assert.match(compose, /typeAheadKeyboardOpenScrollPad/);
  assert.match(compose, /keyboardScrollPad/);
  assert.match(compose, /keyboardDidShow/);
  assert.match(compose, /active:\s*focused\s*\|\|\s*searching|EmotionPicker/);
  assert.match(compose, /scrollRef=\{scrollRef\}/);

  assert.match(fit, /typeAheadReservedExtraBelow/);
  assert.match(fit, /typeAheadKeyboardOverlap/);
  assert.match(fit, /TYPEAHEAD_MIN_VISIBLE_ROWS/);
  assert.match(fit, /keyboardDidShow/);
  // Focus still lifts immediately — Build 87 must stay intact.
  assert.match(fit, /typeAheadScrollDeltaToClearKeyboard/);

  assert.match(feeling, /active:\s*focused\s*\|\|\s*searching/);
  assert.match(feeling, /maxHeight=\{listMaxHeight\}/);
  assert.match(topic, /active:\s*focused\s*\|\|\s*searching/);
  assert.match(topic, /maxHeight=\{listMaxHeight\}/);
  assert.match(list, /maxHeight != null \? \{ maxHeight \}/);

  assert.match(core, /samewave-build-92-dropdown-suggestions/);
  assert.match(core, /TYPEAHEAD_MIN_VISIBLE_ROWS = 5/);
});
