import React, { useCallback, useEffect, useState } from "react";
import { AppState, type AppStateStatus, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Txt } from "@/components/Txt";
import {
  dismissRippleRemovedNotice,
  peekRippleRemovedNotice,
  refreshRippleRemovedNotice,
  subscribeRippleRemovedNotice,
} from "@/core/rippleRemovedNotice";
import { useSession } from "@/state/session";
import { colors, space } from "@/theme";

/** Shown once when a pending Ripple was cleared by an owner remove-upload. */
export function RippleRemovedNoticeBanner() {
  const insets = useSafeAreaInsets();
  const session = useSession();
  const signedIn = session.status === "signedIn";
  const getToken = session.getToken;
  const [visible, setVisible] = useState(() => peekRippleRemovedNotice().pending);
  const [message, setMessage] = useState(() => peekRippleRemovedNotice().message);

  const refresh = useCallback(async () => {
    if (!signedIn) {
      setVisible(false);
      return;
    }
    const next = await refreshRippleRemovedNotice(getToken);
    setVisible(next.pending);
    setMessage(next.message);
  }, [getToken, signedIn]);

  useEffect(() => {
    if (!signedIn) return;
    void refresh();
    const unsub = subscribeRippleRemovedNotice(() => {
      const peek = peekRippleRemovedNotice();
      setVisible(peek.pending);
      setMessage(peek.message);
    });
    const onChange = (state: AppStateStatus) => {
      if (state === "active") void refresh();
    };
    const sub = AppState.addEventListener("change", onChange);
    return () => {
      unsub();
      sub.remove();
    };
  }, [refresh, signedIn]);

  if (!signedIn || !visible) return null;

  return (
    <View
      pointerEvents="box-none"
      style={[styles.wrap, { top: Math.max(insets.top, space.sm) + 52 }]}
    >
      <View style={styles.banner} accessibilityRole="alert">
        <Txt variant="body" style={styles.text} numberOfLines={2}>
          {message}
        </Txt>
        <Pressable
          onPress={() => void dismissRippleRemovedNotice(getToken).then(() => setVisible(false))}
          accessibilityRole="button"
          accessibilityLabel="Dismiss notice"
          hitSlop={10}
          style={styles.dismiss}
        >
          <Txt tone="secondary" style={styles.dismissTxt}>
            ×
          </Txt>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: "absolute",
    left: 0,
    right: 0,
    zIndex: 39,
    paddingHorizontal: space.md,
  },
  banner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.waterSoft,
    borderRadius: 12,
    paddingVertical: 10,
    paddingLeft: 14,
    paddingRight: 8,
    gap: 8,
  },
  text: {
    flex: 1,
    color: colors.ink,
    fontSize: 14,
    lineHeight: 18,
  },
  dismiss: {
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  dismissTxt: {
    fontSize: 16,
    lineHeight: 18,
  },
});