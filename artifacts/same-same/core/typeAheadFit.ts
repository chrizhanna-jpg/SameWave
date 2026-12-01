/** Pure layout helpers for Feeling / Topic type-ahead row budgets. */

export const TYPEAHEAD_ROW_HEIGHT = 48;
export const TYPEAHEAD_LIST_PAD = 4;
export const TYPEAHEAD_MAX_ROWS = 6;
export const TYPEAHEAD_MIN_ROWS = 3;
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
