import React, { useSyncExternalStore } from "react";
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Frost } from "@/components/Frost";
import { Txt } from "@/components/Txt";
import { topicDisplayLabel } from "@/data/topics";
import {
  exitTodaysTopicFlow,
  getDraft,
  isTodaysTopicFlow,
  subscribeDraft,
} from "@/state/draft";
import { colors, font, radius, space } from "@/theme";

interface Props {
  /** Extra top offset when the parent already pads safe-area (e.g. under a Header). */
  insetTop?: boolean;
  /** Light ink on dark camera chrome. */
  overDark?: boolean;
  style?: StyleProp<ViewStyle>;
}

/**
 * Slim "Today's topic: <name>" bar — only when Home's Today's topic button
 * started this compose loop (`isTodaysTopicFlow`).
 */
export function TodaysTopicHeading({ insetTop = false, overDark = false, style }: Props) {
  const insets = useSafeAreaInsets();
  const draft = useSyncExternalStore(subscribeDraft, getDraft, getDraft);
  if (!isTodaysTopicFlow()) return null;
  const label = topicDisplayLabel(draft.topic) ?? "Today's topic";
  const a11y = `Today's topic: ${label}`;

  return (
    <View
      style={[
        styles.wrap,
        insetTop && { paddingTop: insets.top + space.xs },
        style,
      ]}
      accessibilityLabel={a11y}
    >
      <Frost
        kind="bar"
        intensity={overDark ? 48 : 68}
        style={styles.frost}
        contentStyle={[styles.pad, overDark ? styles.padDark : styles.padLight]}
      >
        <Txt
          variant="quiet"
          tone={overDark ? "white" : "secondary"}
          center
          style={styles.line}
        >
          Today&apos;s topic:{" "}
          <Txt
            variant="quiet"
            tone={overDark ? "white" : "moon"}
            style={styles.topic}
          >
            {label}
          </Txt>
        </Txt>
        <Pressable
          onPress={exitTodaysTopicFlow}
          accessibilityRole="button"
          accessibilityLabel="Clear today's topic"
          hitSlop={8}
          style={styles.clear}
        >
          <Txt variant="quiet" tone={overDark ? "white" : "moon"} center>
            Clear
          </Txt>
        </Pressable>
      </Frost>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignSelf: "stretch",
    alignItems: "center",
    paddingHorizontal: space.md,
    marginBottom: space.sm,
    zIndex: 2,
  },
  frost: { alignSelf: "center", maxWidth: "100%" },
  pad: {
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderRadius: radius.pill,
    alignItems: "center",
    gap: 2,
  },
  clear: { paddingVertical: 2, paddingHorizontal: space.sm },
  padLight: { backgroundColor: colors.background },
  padDark: { backgroundColor: "rgba(26, 36, 37, 0.72)" },
  line: { textAlign: "center" },
  topic: { fontFamily: font.bold },
});
