/** Pure layout helpers for Feeling / Topic type-ahead row budgets. */

export const TYPEAHEAD_ROW_HEIGHT = 48;
export const TYPEAHEAD_LIST_PAD = 4;
export const TYPEAHEAD_MAX_ROWS = 6;
export const TYPEAHEAD_MIN_ROWS = 3;
/**
 * Keyboard-open floor: keep 4–5 Feeling / Topic suggestions visible at once
 * instead of collapsing the panel to a single row above the Android keyboard.
 */
export const TYPEAHEAD_MIN_VISIBLE_ROWS = 5;
/** Visible dropdown floor (~4 rows). Build 92 asks for ~180–220px of clearance. */
export const TYPEAHEAD_DROPDOWN_MIN_HEIGHT = 200;
/** Matches TypeAheadList `marginTop` (theme space.sm) — must leave room above keyboard. */
export const TYPEAHEAD_LIST_MARGIN_TOP = 8;
/** Small gap between suggestion panel bottom and the top of the keyboard. */
export const TYPEAHEAD_KEYBOARD_GAP = 10;

export function typeAheadListHeight(rows: number): number {
  if (rows <= 0) return 0;
  return TYPEAHEAD_LIST_PAD * 2 + rows * TYPEAHEAD_ROW_HEIGHT;
}

/**
 * Y of the last pixel still above the keyboard (or home indicator).
 * When the keyboard is up its height already reaches the screen bottom — only
 * add a small gap; do not double-count safe-area. When closed, respect safe bottom.
 */
export function typeAheadVisibleBottom(
  windowHeight: number,
  keyboardHeight: number,
  safeBottom: number,
  gap = TYPEAHEAD_KEYBOARD_GAP,
): number {
  if (keyboardHeight > 0) {
    return Math.max(0, windowHeight - keyboardHeight - gap);
  }
  return Math.max(0, windowHeight - Math.max(safeBottom, gap));
}

/** How many suggestion rows fit in `availablePx` without scrolling or clipping. */
export function typeAheadRowsThatFit(availablePx: number, prefer = TYPEAHEAD_MAX_ROWS): number {
  if (availablePx <= TYPEAHEAD_LIST_PAD * 2 + TYPEAHEAD_ROW_HEIGHT) {
    // Prefer at least one row; do not force MIN_ROWS past the keyboard.
    return Math.max(1, Math.min(TYPEAHEAD_MIN_ROWS, prefer));
  }
  const fit = Math.floor((availablePx - TYPEAHEAD_LIST_PAD * 2) / TYPEAHEAD_ROW_HEIGHT);
  return Math.max(1, Math.min(prefer, Math.max(1, fit)));
}

/**
 * Catalogue fetch size for Feeling / Topic type-ahead.
 * Visible row budget (`maxRows`) only caps panel height — never the match
 * list. Passing a collapsed budget (1) hid Wonder for "wo" and stuck the
 * dropdown on Surprised after backspace (Build 84).
 */
export function typeAheadFilterLimit(
  _visibleRows?: number,
  catalogLimit = TYPEAHEAD_MAX_ROWS,
): number {
  return Math.max(1, catalogLimit);
}

/**
 * Space under the text field for the suggestion panel.
 * `fieldHeight` must be the input only — including the open list makes
 * roomBelow collapse and the next query paints a single leftover row.
 */
export function typeAheadRoomBelowField(
  visibleBottom: number,
  fieldY: number,
  fieldHeight: number,
  gap = TYPEAHEAD_LIST_MARGIN_TOP,
): number {
  return Math.max(0, visibleBottom - (fieldY + fieldHeight) - gap);
}

/** Keep in the Android bundle so release AABs can prove the Build 85 fix. */
export const BUILD_85_AUTOCOMPLETE_MARKER = "samewave-build-85-autocomplete-fix";

/** Breathing room between the focused field (or suggestion list) and the keyboard. */
export const TYPEAHEAD_FOCUS_CLEARANCE = 16;

/**
 * How far to scroll so `fieldBottom + clearance + extraBelow` sits strictly
 * above the keyboard line (`visibleBottom`). Zero when it already fits.
 */
export function typeAheadScrollDeltaToClearKeyboard(input: {
  fieldY: number;
  fieldHeight: number;
  visibleBottom: number;
  clearance?: number;
  extraBelow?: number;
}): number {
  const clearance = input.clearance ?? TYPEAHEAD_FOCUS_CLEARANCE;
  const extraBelow = Math.max(0, input.extraBelow ?? 0);
  const targetBottom = input.fieldY + input.fieldHeight + clearance + extraBelow;
  return Math.max(0, targetBottom - input.visibleBottom);
}

export function typeAheadNextScrollY(currentY: number, delta: number): number {
  return Math.max(0, currentY + Math.max(0, delta));
}

/** Keep in the Android bundle so release AABs can prove the Build 87 fix. */
export const BUILD_87_KEYBOARD_FOCUS_SCROLL_MARKER = "samewave-build-87-keyboard-focus-scroll";

/** Keep in the Android bundle so release AABs can prove the Build 92 fix. */
export const BUILD_92_DROPDOWN_SUGGESTIONS_MARKER = "samewave-build-92-dropdown-suggestions";

/**
 * Height reserved under the focused field so 4–5 suggestion rows can sit
 * above the keyboard (list body + the list's marginTop).
 */
export function typeAheadDropdownReserveHeight(
  rows = TYPEAHEAD_MIN_VISIBLE_ROWS,
): number {
  return (
    Math.max(TYPEAHEAD_DROPDOWN_MIN_HEIGHT, typeAheadListHeight(rows)) +
    TYPEAHEAD_LIST_MARGIN_TOP
  );
}

/**
 * Keyboard overlap still covering the layout window.
 * Android `adjustResize` already shrinks `windowHeight`; subtracting the full
 * keyboard height again made `visibleBottom` tiny and clipped the dropdown
 * to one row. Overlay keyboards (no resize) still use the reported height.
 */
export function typeAheadKeyboardOverlap(
  windowHeight: number,
  keyboardHeight: number,
  windowHeightBeforeKeyboard: number,
): number {
  if (keyboardHeight <= 0) return 0;
  const shrunk = Math.max(0, windowHeightBeforeKeyboard - windowHeight);
  if (shrunk >= keyboardHeight * 0.5) {
    return Math.max(0, keyboardHeight - shrunk);
  }
  return keyboardHeight;
}

/**
 * Extra ScrollView bottom padding while the keyboard is open so focusing
 * Feeling / Topic can scroll the field (and a 4–5 row dropdown) up instead of
 * hitting the end of the content.
 */
export function typeAheadKeyboardOpenScrollPad(keyboardHeight: number): number {
  if (keyboardHeight <= 0) return 0;
  return (
    keyboardHeight +
    typeAheadDropdownReserveHeight() +
    TYPEAHEAD_FOCUS_CLEARANCE
  );
}

/**
 * Space to keep under the field when computing focus-scroll.
 * On focus and while typing with the keyboard up, reserve a multi-row
 * dropdown — do not size the scroll from a collapsed 1-row fit.
 */
export function typeAheadReservedExtraBelow(input: {
  keyboardOpen: boolean;
  active: boolean;
  listActive: boolean;
  fittedListHeight: number;
}): number {
  const fitted = Math.max(0, input.fittedListHeight);
  if (!input.keyboardOpen) {
    return input.listActive ? fitted : 0;
  }
  if (!input.active && !input.listActive) return 0;
  return Math.max(fitted, typeAheadDropdownReserveHeight());
}
