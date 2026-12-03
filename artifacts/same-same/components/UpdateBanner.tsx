import React, { useCallback, useEffect, useState } from "react";
import {
  AppState,
  type AppStateStatus,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Txt } from "@/components/Txt";
import {
  currentNativeVersionCode,
  dismissUpdateBanner,
  fetchAndroidUpdateConfig,
  openPlayStoreListing,
  peekDismissedUpdateVersionCode,
  shouldShowUpdateBanner,
  updateBannerMessage,
  type AndroidUpdateConfig,
} from "@/core/updateBanner";
import { colors, space } from "@/theme";

/**
 * Slim dismissible banner when the installed versionCode is behind
 * app-config `android.latestVersionCode`. Never blocks use.
 */
export function UpdateBanner() {
  const insets = useSafeAreaInsets();
  const [config, setConfig] = useState<AndroidUpdateConfig | null>(null);
  const [visible, setVisible] = useState(false);

  const refresh = useCallback(async () => {
    const next = await fetchAndroidUpdateConfig();
    setConfig(next);
    const current = currentNativeVersionCode();
    const show = shouldShowUpdateBanner({
      currentVersionCode: current,
      latestVersionCode: next?.latestVersionCode ?? null,
      dismissedForVersionCode: peekDismissedUpdateVersionCode(),
    });
    if (typeof __DEV__ !== "undefined" && __DEV__) {
      // Helps closed-test preview verification in browser / Metro logs.
      console.log("[update-banner]", {
        current,
        latest: next?.latestVersionCode ?? null,
        show,
      });
    }
    setVisible(show);
  }, []);

  useEffect(() => {
    void refresh();
    const onChange = (state: AppStateStatus) => {
      if (state === "active") void refresh();
    };
    const sub = AppState.addEventListener("change", onChange);
    return () => sub.remove();
  }, [refresh]);

  if (!visible || !config) return null;

  const message = updateBannerMessage(config);

  return (
    <View
      pointerEvents="box-none"
      style={[styles.wrap, { paddingTop: Math.max(insets.top, space.sm) }]}
    >
      <View style={styles.banner} accessibilityRole="alert">
        <Pressable
          style={styles.tap}
          onPress={() => void openPlayStoreListing(config.playStoreUrl)}
          accessibilityRole="button"
          accessibilityLabel={message}
        >
          <Txt variant="body" style={styles.text} numberOfLines={2}>
            {message}
          </Txt>
        </Pressable>
        <Pressable
          onPress={() => {
            dismissUpdateBanner(config.latestVersionCode);
            setVisible(false);
          }}
          accessibilityRole="button"
          accessibilityLabel="Dismiss update banner"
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
    top: 0,
    left: 0,
    right: 0,
    zIndex: 40,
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
    gap: 4,
  },
  tap: {
    flex: 1,
  },
  text: {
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
