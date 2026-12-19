import React, { useEffect, useMemo, useRef } from "react";
import {
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  View,
} from "react-native";

import { Frost } from "@/components/Frost";
import { Txt } from "@/components/Txt";
import { liveIdeaChips, type IdeaChip } from "@/core/homeIdeaChips";
import { useReducedMotion } from "@/device/motion";
import { colors, radius, space } from "@/theme";

type Props = {
  onPick: (chip: IdeaChip) => void;
};

/**
 * Slim drifting row of feeling · topic chips on Home (before a photo).
 */
export function HomeIdeaChips({ onPick }: Props) {
  const chips = useMemo(() => liveIdeaChips(), []);
  const reduced = useReducedMotion();
  const drift = useRef(new Animated.Value(0)).current;

  const loopWidth = useMemo(() => Math.max(chips.length * 168, 320), [chips.length]);

  useEffect(() => {
    if (reduced || chips.length === 0) return;
    drift.setValue(0);
    const anim = Animated.loop(
      Animated.timing(drift, {
        toValue: 1,
        duration: Math.max(28_000, chips.length * 4_500),
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    anim.start();
    return () => anim.stop();
  }, [chips.length, drift, reduced]);

  if (chips.length === 0) return null;

  const translateX = drift.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -loopWidth],
  });

  const row = [...chips, ...chips];

  return (
    <View style={styles.wrap} accessibilityLabel="Moment ideas">
      <Frost kind="bar" style={styles.frost} contentStyle={styles.track}>
        <Animated.View
          style={[
            styles.row,
            reduced ? null : { transform: [{ translateX }], width: loopWidth * 2 },
          ]}
        >
          {row.map((chip, index) => (
            <Pressable
              key={`${chip.label}-${index}`}
              onPress={() => onPick(chip)}
              accessibilityRole="button"
              accessibilityLabel={`Idea: ${chip.label}`}
              style={({ pressed }) => [styles.chip, pressed && styles.chipPressed]}
            >
              <Txt variant="quiet" tone="secondary" numberOfLines={1}>
                {chip.label}
              </Txt>
            </Pressable>
          ))}
        </Animated.View>
      </Frost>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: "100%", marginBottom: space.sm },
  frost: { width: "100%", overflow: "hidden" },
  track: {
    paddingVertical: space.sm,
    overflow: "hidden",
    minHeight: 44,
    justifyContent: "center",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    paddingHorizontal: space.md,
  },
  chip: {
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    maxWidth: 200,
  },
  chipPressed: { opacity: 0.88 },
});