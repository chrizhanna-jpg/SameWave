/**
 * Build 87: focusing This feels… / topic search must lift the box above the
 * Android keyboard before any character is typed. Typing and clearing must
 * keep the field and suggestion rows above the keyboard.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  BUILD_87_KEYBOARD_FOCUS_SCROLL_MARKER,
  TYPEAHEAD_FOCUS_CLEARANCE,
  TYPEAHEAD_KEYBOARD_GAP,
  typeAheadListHeight,
  typeAheadNextScrollY,
  typeAheadScrollDeltaToClearKeyboard,
  typeAheadVisibleBottom,
} from "../core/typeAheadFit";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

/** Realistic phone: field sits in the keyboard band until the screen scrolls. */
const WINDOW = 800;
const KEYBOARD = 320;
const FIELD_H = 48;
const FIELD_Y_BEFORE = 700;

function visibleBottom(): number {
  return typeAheadVisibleBottom(WINDOW, KEYBOARD, 34);
}

test("Build 87 marker is the keyboard focus-scroll string", () => {
  assert.equal(
    BUILD_87_KEYBOARD_FOCUS_SCROLL_MARKER,
    "samewave-build-87-keyboard-focus-scroll",
  );
});

test("focus with no typed characters scrolls the field strictly above the keyboard", () => {
  const bottom = visibleBottom();
  assert.equal(bottom, WINDOW - KEYBOARD - TYPEAHEAD_KEYBOARD_GAP);
  // Before scroll the field sits in the keyboard band.
  assert.ok(FIELD_Y_BEFORE + FIELD_H > WINDOW - KEYBOARD);

  const delta = typeAheadScrollDeltaToClearKeyboard({
    fieldY: FIELD_Y_BEFORE,
    fieldHeight: FIELD_H,
    visibleBottom: bottom,
  });
  assert.ok(delta > 0, "focus must request a scroll before any typing");
  const nextY = typeAheadNextScrollY(0, delta);
  const fieldBottomAfter = FIELD_Y_BEFORE + FIELD_H - (nextY - 0);
  assert.ok(
    fieldBottomAfter + TYPEAHEAD_FOCUS_CLEARANCE <= bottom,
    `field bottom ${fieldBottomAfter} must clear keyboard line ${bottom}`,
  );
  assert.ok(
    fieldBottomAfter < WINDOW - KEYBOARD,
    "field must sit strictly above windowHeight - keyboardHeight",
  );
});

test("typing suggestion rows stay above the keyboard; clearing keeps the field clear", () => {
  const bottom = visibleBottom();
  const listH = typeAheadListHeight(4);
  const typedDelta = typeAheadScrollDeltaToClearKeyboard({
    fieldY: FIELD_Y_BEFORE,
    fieldHeight: FIELD_H,
    visibleBottom: bottom,
    extraBelow: listH,
  });
  const typedScroll = typeAheadNextScrollY(0, typedDelta);
  const fieldBottom = FIELD_Y_BEFORE + FIELD_H - typedScroll;
  const listBottom = fieldBottom + listH;
  assert.ok(listBottom <= bottom, "suggestion rows must not clip behind the keyboard");
  assert.ok(fieldBottom < WINDOW - KEYBOARD);

  // Clearing removes the list but the field must remain above the keyboard
  // at the same scroll — do not snap back under the keyboard.
  const clearedFieldBottom = FIELD_Y_BEFORE + FIELD_H - typedScroll;
  assert.ok(clearedFieldBottom + TYPEAHEAD_FOCUS_CLEARANCE <= bottom);
  assert.equal(
    typeAheadScrollDeltaToClearKeyboard({
      fieldY: FIELD_Y_BEFORE - typedScroll,
      fieldHeight: FIELD_H,
      visibleBottom: bottom,
    }),
    0,
  );
});

test("Feeling and Topic pickers arm keyboard scroll on focus, not only after typing", () => {
  const feeling = readFileSync(path.join(root, "components/TypeAheadPicker.tsx"), "utf8");
  const topic = readFileSync(path.join(root, "components/TopicPicker.tsx"), "utf8");
  const fit = readFileSync(path.join(root, "hooks/useTypeAheadFit.ts"), "utf8");
  const compose = readFileSync(path.join(root, "components/ComposeRipple.tsx"), "utf8");

  assert.match(feeling, /active:\s*focused\s*\|\|\s*searching/);
  assert.match(feeling, /setFocused\(true\)/);
  assert.match(feeling, /searching\s*=\s*fieldOpen\s*&&\s*trimmed\.length\s*>\s*0/);
  assert.match(topic, /active:\s*focused\s*\|\|\s*searching/);
  assert.match(topic, /setFocused\(true\)/);
  assert.match(topic, /trimmedQuery\.length\s*>\s*0/);

  assert.match(fit, /keyboardDidShow/);
  assert.match(fit, /typeAheadScrollDeltaToClearKeyboard/);
  assert.match(fit, /options\.listActive/);
  // Clear while focused must not restore the pre-focus offset.
  assert.match(fit, /Clearing text while/);

  assert.match(compose, /BUILD_87_KEYBOARD_FOCUS_SCROLL_MARKER/);
  assert.match(
    readFileSync(path.join(root, "core/typeAheadFit.ts"), "utf8"),
    /samewave-build-87-keyboard-focus-scroll/,
  );
});
