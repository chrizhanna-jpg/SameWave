import { Redirect } from "expo-router";
import React from "react";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/Button";
import { Txt } from "@/components/Txt";
import { CAPTURE_LOCATION_PERMISSION_DENIED_MESSAGE } from "@/core/captureLocationMessages";
import { space } from "@/theme";

const CAMERA_CHROME = "#1A2425";

/** Dev Playwright capture for the camera location-permission message + action. */
export default function CaptureLocationProblemCapture() {
  if (typeof __DEV__ === "undefined" || !__DEV__) {
    return <Redirect href="/" />;
  }
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.root, { paddingBottom: insets.bottom + space.lg }]}>
      <View style={styles.frame} />
      <View style={styles.problem}>
        <Txt variant="quiet" tone="white" center>
          {CAPTURE_LOCATION_PERMISSION_DENIED_MESSAGE}
        </Txt>
        <Button kind="soft" label="Open Settings" onPress={() => undefined} style={styles.btn} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    width: "100%",
    minHeight: "100%",
    backgroundColor: CAMERA_CHROME,
    justifyContent: "center",
    alignItems: "center",
  },
  frame: {
    width: 280,
    height: 373,
    borderRadius: 16,
    backgroundColor: "#0d1213",
  },
  problem: {
    position: "absolute",
    bottom: 120,
    left: space.lg,
    right: space.lg,
    alignItems: "center",
  },
  btn: { marginTop: space.sm, minWidth: 200 },
});