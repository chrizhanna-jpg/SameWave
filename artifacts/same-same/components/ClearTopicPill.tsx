import React from "react";
import {
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";

import { Txt } from "@/components/Txt";
import { colors, font, layout, radius, space } from "@/theme";

type Props = {
  onPress: () => void;
  /** Light ink on dark camera chrome (TodaysTopicHeading over capture). */
  overDark?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

/**
 * Tappable pill to exit Today's topic flow — used on Ripple compose and heading bar.
 */
export function ClearTopicPill({
  onPress,
  overDark = false,
  accessibilityLabel = "Clear today's topic",
  style,
}: Props) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      hitSlop={layout.hitSlop}
      style={({ pressed }) => [
        styles.pill,
        overDark ? styles.pillDark : styles.pillLight,
        pressed && (overDark ? styles.pressedDark : styles.pressedLight),
        style,
      ]}
    >
      <View style={styles.row}>
        <Txt
          variant="quiet"
          tone={overDark ? "white" : "primary"}
          style={styles.label}
        >
          Clear
        </Txt>
        <Txt
          variant="quiet"
          tone={overDark ? "white" : "secondary"}
          style={styles.glyph}
          accessibilityElementsHidden
        >
          ×
        </Txt>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: {
    minHeight: 32,
    borderRadius: radius.pill,
    borderWidth: 1,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "center",
  },
  pillLight: {
    backgroundColor: colors.softAccent,
    borderColor: colors.waterSoft,
  },
  pillDark: {
    backgroundColor: "rgba(213, 224, 200, 0.32)",
    borderColor: "rgba(255, 255, 255, 0.38)",
  },
  pressedLight: {
    opacity: 0.9,
    backgroundColor: colors.waterPale,
  },
  pressedDark: { opacity: 0.88 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
  },
  label: { fontFamily: font.bold },
  glyph: {
    fontFamily: font.bold,
    fontSize: 15,
    lineHeight: 18,
    marginTop: -1,
  },
});