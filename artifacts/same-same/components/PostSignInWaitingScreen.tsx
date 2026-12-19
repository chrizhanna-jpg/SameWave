import React, { useEffect, useRef, useState } from "react";
import { Animated, StyleSheet, View } from "react-native";

import { LaunchSplash } from "@/components/LaunchSplash";
import { Txt } from "@/components/Txt";
import { NATIVE_DRIVER, useReducedMotion } from "@/device/motion";
import {
  POST_SIGNIN_SLOW_HINT_DELAY_MS,
  POST_SIGNIN_SLOW_HINT_MESSAGE,
} from "@/core/postSignInBootstrap";
import { colors, motion, space } from "@/theme";

/** Splash stage size — keep in sync with LaunchSplash rings box. */
const RINGS_SIZE = 340;

interface Props {
  /** When false, timers reset and the hint stays hidden. */
  showSlowHint: boolean;
}

/**
 * Branded post-sign-in wait: launch splash plus a single optional line after a
 * long wait (explicit product exception — no other status copy).
 */
export function PostSignInWaitingScreen({ showSlowHint }: Props) {
  const reduced = useReducedMotion();
  const opacity = useRef(new Animated.Value(0)).current;
  const [hintVisible, setHintVisible] = useState(false);

  useEffect(() => {
    if (!showSlowHint) {
      setHintVisible(false);
      opacity.setValue(0);
      return;
    }
    setHintVisible(false);
    opacity.setValue(0);
    const timer = setTimeout(() => setHintVisible(true), POST_SIGNIN_SLOW_HINT_DELAY_MS);
    return () => clearTimeout(timer);
  }, [showSlowHint, opacity]);

  useEffect(() => {
    if (!hintVisible) return;
    if (reduced) {
      opacity.setValue(1);
      return;
    }
    Animated.timing(opacity, {
      toValue: 1,
      duration: motion.fadeQuick,
      useNativeDriver: NATIVE_DRIVER,
    }).start();
  }, [hintVisible, reduced, opacity]);

  return (
    <View style={styles.root}>
      <LaunchSplash playSound={false} />
      {hintVisible ? (
        <Animated.View style={[styles.hint, { opacity }]} pointerEvents="none">
          <Txt variant="body" tone="secondary" center style={styles.hintText}>
            {POST_SIGNIN_SLOW_HINT_MESSAGE}
          </Txt>
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.background,
  },
  hint: {
    position: "absolute",
    left: space.lg,
    right: space.lg,
    top: "50%",
    marginTop: RINGS_SIZE / 2 + space.lg,
    alignItems: "center",
    zIndex: 101,
  },
  hintText: {
    maxWidth: 320,
    fontSize: 17,
    lineHeight: 24,
  },
});