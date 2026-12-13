import { usePathname } from "expo-router";
import React, { useEffect, useRef } from "react";
import { AppState as NativeAppState, StyleSheet, View } from "react-native";

import { PostSignInWaitingScreen } from "@/components/PostSignInWaitingScreen";
import {
  postSignInBootstrapPending,
  postSignInBootstrapRetryDelayMs,
} from "@/core/postSignInBootstrap";
import { uiShotsBuildEnabled } from "@/core/uiShots";
import { useAppState } from "@/state/AppState";
import { useSession } from "@/state/session";
import { colors } from "@/theme";

/** Extra wait after `slow` before a quiet boot retry (server wake can exceed BOOT_SLOW_MS). */
const SLOW_BOOT_RETRY_AFTER_MS = 45_000;

/**
 * One steady launch-style screen after Clerk sign-in until AppState boot finishes.
 * One optional slow-hint line after 8s; otherwise no on-screen status copy.
 */
export function PostSignInBootstrapOverlay() {
  const session = useSession();
  const { ready, country, boot, bootAttempt, retryBoot } = useAppState();
  const pathname = usePathname();
  const slowSince = useRef<number | null>(null);
  const signedIn = session.status === "signedIn";

  const visible =
    !uiShotsBuildEnabled() &&
    postSignInBootstrapPending({ signedIn, ready, country, boot });

  useEffect(() => {
    if (boot === "slow") {
      if (slowSince.current == null) slowSince.current = Date.now();
      return;
    }
    slowSince.current = null;
  }, [boot]);

  useEffect(() => {
    if (!visible || boot !== "failed") return;
    const delay = postSignInBootstrapRetryDelayMs(bootAttempt);
    if (__DEV__) {
      console.log(
        `[post-sign-in-bootstrap] scheduling quiet retry in ${delay}ms (attempt ${bootAttempt})`,
      );
    }
    const timer = setTimeout(() => {
      if (__DEV__) console.log("[post-sign-in-bootstrap] quiet retry after boot failure");
      retryBoot();
    }, delay);
    return () => clearTimeout(timer);
  }, [visible, boot, bootAttempt, retryBoot]);

  useEffect(() => {
    if (!visible || boot !== "slow" || slowSince.current == null) return;
    const elapsed = Date.now() - slowSince.current;
    const wait = Math.max(0, SLOW_BOOT_RETRY_AFTER_MS - elapsed);
    const timer = setTimeout(() => {
      if (__DEV__) {
        console.log("[post-sign-in-bootstrap] quiet retry after prolonged slow boot");
      }
      slowSince.current = Date.now();
      retryBoot();
    }, wait);
    return () => clearTimeout(timer);
  }, [visible, boot, bootAttempt, retryBoot]);

  useEffect(() => {
    if (!visible) return;
    const sub = NativeAppState.addEventListener("change", (state) => {
      if (state !== "active") return;
      if (__DEV__) {
        console.log(
          "[post-sign-in-bootstrap] resumed while bootstrap pending",
          { boot, ready, country, pathname },
        );
      }
    });
    return () => sub.remove();
  }, [visible, boot, ready, country, pathname]);

  if (!visible) return null;

  return (
    <View style={styles.layer} pointerEvents="box-none" accessibilityLabel="SameWave">
      <PostSignInWaitingScreen showSlowHint={visible} />
    </View>
  );
}

const styles = StyleSheet.create({
  layer: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: colors.background,
    zIndex: 250,
  },
});