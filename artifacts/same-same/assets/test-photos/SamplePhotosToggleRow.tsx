import React from "react";
import { StyleSheet, View } from "react-native";

import { Button } from "@/components/Button";
import { Txt } from "@/components/Txt";
import { writeSamplePhotosToggle } from "@/core/testPhotos";
import { colors, space } from "@/theme";

/**
 * Account row for preview-only sample photos (Match + Ripples received).
 * Lives under `assets/test-photos/` so Metro swaps it for a null stub when
 * EXPO_PUBLIC_TEST_PHOTOS is off — keeping the label out of production.
 * Rendered near the top of Account (own card), not under Notifications.
 */
export function SamplePhotosToggleRow({
  on,
  setOn,
}: {
  on: boolean;
  setOn: (next: boolean) => void;
}) {
  return (
    <View
      style={styles.row}
      accessibilityLabel="Sample photos (preview only)"
      accessibilityRole="switch"
      accessibilityState={{ checked: on }}
      testID="sample-photos-toggle"
    >
      <View style={styles.fill}>
        <Txt>Sample photos (preview only)</Txt>
        <Txt variant="quiet" tone="secondary">
          {on
            ? "On — Match and Ripples received use local fixtures (never the API)"
            : "Off — live API only"}
        </Txt>
      </View>
      <Button
        kind="quiet"
        label={on ? "Turn off" : "Turn on"}
        onPress={() => {
          const next = !on;
          setOn(next);
          void writeSamplePhotosToggle(next);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    marginTop: space.md,
    paddingVertical: space.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  fill: { flex: 1 },
});