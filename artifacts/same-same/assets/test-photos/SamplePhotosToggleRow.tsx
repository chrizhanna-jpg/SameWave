import React from "react";
import { StyleSheet, View } from "react-native";

import { Button } from "@/components/Button";
import { Txt } from "@/components/Txt";
import { writeSamplePhotosToggle } from "@/core/testPhotos";
import { space } from "@/theme";

/**
 * Account row for preview-only Sample data (Ripples / Waves / Match).
 * Lives under `assets/test-photos/` so Metro swaps it for a null stub when
 * EXPO_PUBLIC_TEST_PHOTOS is off — keeping the label out of production.
 */
export function SamplePhotosToggleRow({
  on,
  setOn,
}: {
  on: boolean;
  setOn: (next: boolean) => void;
}) {
  return (
    <View style={styles.row}>
      <View style={styles.fill}>
        <Txt variant="quiet" tone="secondary">
          Sample data
        </Txt>
        <Txt>
          {on
            ? "On — Ripples, Waves, and Match use local fixtures (GB / IE / AU / IN GPS)"
            : "Off"}
        </Txt>
        <Txt variant="quiet" tone="secondary">
          Real library picks on Android still lose GPS in Expo Go until build 58
          (PR #72). Samples keep lat/lng for map + kinship tests.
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
  },
  fill: { flex: 1 },
});
