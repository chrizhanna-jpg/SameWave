import { Redirect } from "expo-router";
import React from "react";
import { StyleSheet, View } from "react-native";

import { PostSignInWaitingScreen } from "@/components/PostSignInWaitingScreen";
import { colors } from "@/theme";

/**
 * Dev-only capture route (not a UI_SHOTS *-shot.tsx shell).
 * Same pixels as PostSignInBootstrapOverlay for Playwright screenshots.
 */
export default function PostSignInWaitCapture() {
  if (typeof __DEV__ === "undefined" || !__DEV__) {
    return <Redirect href="/" />;
  }
  return (
    <View style={styles.root}>
      <PostSignInWaitingScreen showSlowHint />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.background,
  },
});