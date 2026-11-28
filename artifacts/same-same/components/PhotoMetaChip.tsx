import React from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";

import { Scrim } from "@/components/Scrim";
import { Txt } from "@/components/Txt";
import { photoMetaChipText } from "@/core/photoMeta";
import { space } from "@/theme";

interface Props {
  /** Emotion id (`data/emotions`). */
  emotion?: string | null;
  /** Topic / theme id (`data/topics`). */
  topic?: string | null;
  style?: StyleProp<ViewStyle>;
  /** Optional prefix, e.g. "You" / "Them" on the Discover sheet. */
  label?: string | null;
  /**
   * When true (Match action row), stay between SoftIconDisc buttons. Allows up
   * to two lines so labels like "Happy · Coffee & tea" stay complete on ≤360
   * phones instead of truncating to "Coffe…".
   */
  compact?: boolean;
}

/**
 * Quiet feeling · topic line for a photograph. Never includes place.
 */
export function PhotoMetaChip({ emotion, topic, style, label, compact = false }: Props) {
  const text = photoMetaChipText({ emotion, topic, label });
  if (!text) return null;

  return (
    <View style={[styles.wrap, compact && styles.wrapCompact, style]} pointerEvents="none">
      <Scrim kind="light" style={[styles.scrim, compact && styles.scrimCompact]}>
        <Txt
          variant="quiet"
          center
          numberOfLines={compact ? 2 : undefined}
          style={compact ? styles.compactText : undefined}
        >
          {text}
        </Txt>
      </Scrim>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: "center" },
  wrapCompact: {
    flex: 1,
    minWidth: 0,
    maxWidth: "100%",
    paddingHorizontal: space.xs,
  },
  scrim: {
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
  },
  scrimCompact: {
    maxWidth: "100%",
    paddingHorizontal: space.sm,
  },
  /** Slightly tighter quiet line so two wrapped lines fit the action row. */
  compactText: {
    fontSize: 11,
    lineHeight: 14,
  },
});
