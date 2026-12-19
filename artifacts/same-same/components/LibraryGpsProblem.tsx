import React from "react";
import { Linking, StyleSheet, View, type ViewStyle } from "react-native";

import { Button } from "@/components/Button";
import { Txt } from "@/components/Txt";
import type { CaptureLocationProblemAction } from "@/core/captureLocationMessages";
import { openDeviceLocationSettings } from "@/device/location";
import { space } from "@/theme";

type Props = {
  message: string;
  action: CaptureLocationProblemAction;
  tone?: "ember" | "white";
  style?: ViewStyle;
};

/** Short library-GPS message with Open Settings / Turn on location — never text-only. */
export function LibraryGpsProblem({ message, action, tone = "ember", style }: Props) {
  return (
    <View style={[styles.wrap, style]}>
      <Txt variant="quiet" tone={tone} center>
        {message}
      </Txt>
      {action === "open_app_settings" ? (
        <Button
          kind="soft"
          label="Open Settings"
          onPress={() => void Linking.openSettings().catch(() => undefined)}
          style={styles.btn}
        />
      ) : null}
      {action === "open_location_settings" ? (
        <Button
          kind="soft"
          label="Turn on location"
          onPress={() => void openDeviceLocationSettings().catch(() => undefined)}
          style={styles.btn}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: "center",
    gap: space.sm,
    paddingHorizontal: space.lg,
  },
  btn: { alignSelf: "center", minWidth: 200 },
});