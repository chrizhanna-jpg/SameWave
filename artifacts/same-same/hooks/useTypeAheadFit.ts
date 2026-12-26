/**
 * Caps type-ahead rows so the whole suggestion panel fits above the keyboard,
 * and scrolls the compose screen so the list is not clipped.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Keyboard,
  Platform,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import type { ScreenScroll } from "@/components/Screen";
import {
  TYPEAHEAD_FOCUS_CLEARANCE,
  TYPEAHEAD_LIST_MARGIN_TOP,
  TYPEAHEAD_MAX_ROWS,
  TYPEAHEAD_MIN_VISIBLE_ROWS,
  typeAheadDropdownReserveHeight,
  typeAheadKeyboardOverlap,
  typeAheadListHeight,
  typeAheadNextScrollY,
  typeAheadReservedExtraBelow,
  typeAheadRoomBelowField,
  typeAheadRowsThatFit,
  typeAheadScrollDeltaToClearKeyboard,
  typeAheadVisibleBottom,
} from "@/core/typeAheadFit";

/** Space between the TextInput bottom and the list content (list marginTop). */
const INPUT_GAP = TYPEAHEAD_LIST_MARGIN_TOP;

type Measurable = {
  measureInWindow?: (
    callback: (x: number, y: number, w: number, h: number) => void,
  ) => void;
};

export function useTypeAheadFit(options: {
  /** True while the field is focused or the suggestion list is open. */
  active: boolean;
  /**
   * True while the suggestion list is showing. Focus alone still scrolls the
   * input above the keyboard; the list height is added only while typing.
   */
  listActive?: boolean;
  /**
   * Bumps when the suggestion list appears or query changes so we re-measure
   * after the panel mounts (Feeling: keyboard often rose before any matches).
   */
  layoutKey?: string | number;
  scrollRef?: React.MutableRefObject<ScreenScroll | null>;
  /** Host view around the TextInput only — never the open suggestion list. */
  fieldRef?: React.RefObject<Measurable | null> | React.MutableRefObject<Measurable | null>;
  /** Current ScrollView offset — Compose tracks this via Screen onScroll. */
  scrollYRef?: React.MutableRefObject<number>;
}) {
  // RN 0.88 View ref typings are awkward — callers pass a View ref cast at the call site.
  const { height: windowHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [maxRows, setMaxRows] = useState(TYPEAHEAD_MAX_ROWS);
  /** Scroll offset before the list opened — restore on clear so the title does not flash. */
  const scrollBeforeActive = useRef<number | null>(null);
  /** Full window height before the keyboard — detect Android adjustResize. */
  const windowHeightBeforeKeyboard = useRef(windowHeight);

  useEffect(() => {
    if (keyboardHeight <= 0) {
      windowHeightBeforeKeyboard.current = windowHeight;
    }
  }, [keyboardHeight, windowHeight]);

  useEffect(() => {
    const show = Keyboard.addListener(
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow",
      (event) => setKeyboardHeight(event.endCoordinates.height),
    );
    const hide = Keyboard.addListener(
      Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide",
      () => setKeyboardHeight(0),
    );
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  const recompute = useCallback(() => {
    const field = options.fieldRef?.current;
    const overlap = typeAheadKeyboardOverlap(
      windowHeight,
      keyboardHeight,
      windowHeightBeforeKeyboard.current,
    );
    const visibleBottom = typeAheadVisibleBottom(
      windowHeight,
      overlap,
      insets.bottom,
    );
    if (!field || !options.active) {
      // No measure yet — leave room for keyboard on a small phone.
      const visible = visibleBottom - insets.top - 180;
      setMaxRows(typeAheadRowsThatFit(visible, TYPEAHEAD_MAX_ROWS));
      return;
    }
    if (typeof field.measureInWindow !== "function") {
      const visible = visibleBottom - insets.top - 180;
      setMaxRows(typeAheadRowsThatFit(visible, TYPEAHEAD_MAX_ROWS));
      return;
    }
    field.measureInWindow((_x, y, _w, h) => {
      const roomBelow = typeAheadRoomBelowField(visibleBottom, y, h, INPUT_GAP);
      let rows = typeAheadRowsThatFit(roomBelow, TYPEAHEAD_MAX_ROWS);
      const fittedListH = options.listActive ? typeAheadListHeight(rows) + INPUT_GAP : 0;
      // Reserve 4–5 suggestion rows on focus and while typing. Sizing extraBelow
      // from a collapsed 1-row fit only scrolled far enough to keep that one row.
      const extraBelow = typeAheadReservedExtraBelow({
        keyboardOpen: keyboardHeight > 0,
        active: options.active,
        listActive: Boolean(options.listActive),
        fittedListHeight: fittedListH,
      });
      const overflow = typeAheadScrollDeltaToClearKeyboard({
        fieldY: y,
        fieldHeight: h,
        visibleBottom,
        clearance: TYPEAHEAD_FOCUS_CLEARANCE,
        extraBelow,
      });

      if (overflow > 0 && options.scrollRef?.current) {
        const currentY = options.scrollYRef?.current ?? 0;
        const nextY = typeAheadNextScrollY(currentY, overflow);
        options.scrollRef.current.scrollTo({
          y: nextY,
          animated: true,
        });
        if (options.scrollYRef) options.scrollYRef.current = nextY;
        // After scrolling, room below the field grows by ~overflow.
        rows = typeAheadRowsThatFit(roomBelow + overflow, TYPEAHEAD_MAX_ROWS);
      }
      if (keyboardHeight > 0 && options.active) {
        const reservedRoom = Math.max(roomBelow, typeAheadDropdownReserveHeight() - INPUT_GAP);
        const reservedRows = typeAheadRowsThatFit(
          overflow > 0 ? roomBelow + overflow : reservedRoom,
          TYPEAHEAD_MAX_ROWS,
        );
        rows = Math.max(rows, Math.min(TYPEAHEAD_MIN_VISIBLE_ROWS, reservedRows, TYPEAHEAD_MAX_ROWS));
      }
      setMaxRows(rows);
    });
  }, [
    options.active,
    options.listActive,
    options.fieldRef,
    options.scrollRef,
    options.scrollYRef,
    keyboardHeight,
    windowHeight,
    insets.bottom,
    insets.top,
  ]);

  useEffect(() => {
    if (!options.active) {
      setMaxRows(TYPEAHEAD_MAX_ROWS);
      const restore = scrollBeforeActive.current;
      scrollBeforeActive.current = null;
      // Leaving the field restores the pre-focus offset. Clearing text while
      // still focused must not do this — that dropped the box back onto the
      // keyboard. The restore also keeps the Send a ripple title from flashing
      // only after blur, once the keyboard is gone.
      if (restore != null && options.scrollRef?.current) {
        options.scrollRef.current.scrollTo({ y: restore, animated: false });
        if (options.scrollYRef) options.scrollYRef.current = restore;
      }
      return;
    }
    if (scrollBeforeActive.current == null) {
      scrollBeforeActive.current = options.scrollYRef?.current ?? 0;
    }
    // Android Expo Go has no KeyboardAvoidingView padding — scroll is the only
    // way the Feeling list sits above the keyboard. Re-run when the list mounts
    // (layoutKey) as well as when the keyboard height changes.
    const delay = Platform.OS === "ios" ? 50 : 100;
    const t = setTimeout(recompute, delay);
    // Second pass after layout settles (list just appeared under an open keyboard).
    const t2 = setTimeout(recompute, delay + 120);
    // Third pass after keyboard-open ScrollView padding lands so Topic can
    // still scroll high enough for a multi-row dropdown.
    const t3 = setTimeout(recompute, delay + 280);
    return () => {
      clearTimeout(t);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [options.active, options.layoutKey, keyboardHeight, recompute, options.scrollRef, options.scrollYRef]);

  return { maxRows, recompute, keyboardHeight };
}

/** Track ScrollView offset for type-ahead scroll compensation. */
export function onScrollY(
  scrollYRef: React.MutableRefObject<number>,
  event: NativeSyntheticEvent<NativeScrollEvent>,
): void {
  scrollYRef.current = event.nativeEvent.contentOffset.y;
}
