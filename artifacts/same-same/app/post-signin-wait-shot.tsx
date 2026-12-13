import { Redirect } from "expo-router";
import React from "react";
import { StyleSheet, View } from "react-native";

import { LaunchSplash } from "@/components/LaunchSplash";
import { colors } from "@/theme";

/**
 * Dev-only: same pixels as PostSignInBootstrapOverlay (LaunchSplash, no status copy).
 * Used for Playwright screenshots — not shipped in production bundles.
 */
export default function PostSignInWaitShot() {
  if (typeof __DEV__ === "undefined" || !__DEV__) {
    return <Redirect href="/" />;
  }
  return (
    <View style={styles.root}>
      <LaunchSplash playSound={false} />
    </View>
  );
}