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
  TYPEAHEAD_LIST_MARGIN_TOP,
  TYPEAHEAD_MAX_ROWS,
  typeAheadListHeight,
  typeAheadRoomBelowField,
  typeAheadRowsThatFit,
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
  active: boolean;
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
    const visibleBottom = typeAheadVisibleBottom(
      windowHeight,
      keyboardHeight,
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
      const listH = typeAheadListHeight(rows);
      const listBottom = y + h + INPUT_GAP + listH;

      if (listBottom > visibleBottom && options.scrollRef?.current) {
        const overflow = listBottom - visibleBottom + TYPEAHEAD_LIST_MARGIN_TOP;
        const currentY = options.scrollYRef?.current ?? 0;
        options.scrollRef.current.scrollTo({
          y: Math.max(0, currentY + overflow),
          animated: true,
        });
        // After scrolling, room below the field grows by ~overflow.
        rows = typeAheadRowsThatFit(roomBelow + overflow, TYPEAHEAD_MAX_ROWS);
      }
      setMaxRows(rows);
    });
  }, [
    options.active,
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
      // Clearing the query unmounts the list and used to clamp-scroll the
      // Ripple title ("Send a ripple") into the top edge for a frame.
      if (restore != null && options.scrollRef?.current) {
        options.scrollRef.current.scrollTo({ y: restore, animated: false });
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
    return () => {
      clearTimeout(t);
      clearTimeout(t2);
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
