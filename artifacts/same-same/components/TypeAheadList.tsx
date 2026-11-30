/**
 * Shared Feeling / Topic suggestion list: plain labels, opaque panel,
 * body-sized type (~16), ~48pt rows. Parent caps visible height so the
 * panel fits above the keyboard; longer browse lists (home & garden Topics)
 * scroll inside that height.
 *
 * Optional `accentId` paints exactly one row (e.g. Topic "Something else")
 * with sunlit sage so it reads as a special tappable action — other rows stay
 * plain on the white panel.
 */
import React from "react";
import { Pressable, ScrollView, StyleSheet } from "react-native";

import { Txt } from "@/components/Txt";
import { TYPEAHEAD_ROW_HEIGHT } from "@/core/typeAheadFit";
import { colors, font, radius, space } from "@/theme";

interface RowItem {
  id: string;
  label: string;
}

interface Props {
  items: readonly RowItem[];
  selectedId: string | null;
  onPick: (id: string) => void;
  /** Visible panel height; when content is taller, the list scrolls. */
  maxHeight?: number;
  /**
   * Exactly one row id to tint (Topic Something else). Official Feeling /
   * Topic rows stay uncolored.
   */
  accentId?: string | null;
}

export function TypeAheadList({
  items,
  selectedId,
  onPick,
  maxHeight,
  accentId = null,
}: Props) {
  if (items.length === 0) return null;
  const rows = items.map((item) => {
    const on = item.id === selectedId;
    const accent = Boolean(accentId && item.id === accentId);
    return (
      <Pressable
        key={item.id}
        onPress={() => onPick(item.id)}
        accessibilityRole="button"
        accessibilityState={{ selected: on }}
        accessibilityLabel={item.label}
        style={[styles.row, on && styles.rowOn, accent && styles.rowAccent]}
      >
        <Txt style={[styles.label, accent && styles.labelAccent]} numberOfLines={1}>
          {item.label}
        </Txt>
      </Pressable>
    );
  });

  // Always a ScrollView so Feeling (short lists) and Topic browse share the
  // same keyboardShouldPersistTaps path — a plain View lets the first tap
  // dismiss the keyboard instead of selecting a row.
  // Always honour maxHeight from useTypeAheadFit so five rows cannot spill
  // a few pixels behind the keyboard when marginTop was omitted from the budget.
  return (
    <ScrollView
      style={[styles.list, maxHeight != null ? { maxHeight } : null]}
      contentContainerStyle={styles.listContent}
      keyboardShouldPersistTaps="handled"
      nestedScrollEnabled
      accessibilityRole="list"
    >
      {rows}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  list: {
    marginTop: space.sm,
    backgroundColor: colors.white,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    paddingVertical: space.xs,
    // Solid white behind body text over the frosted / photo scene (WCAG AA).
    shadowColor: "#3F4A4B",
    shadowOpacity: 0.12,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  listContent: {
    paddingVertical: 0,
  },
  row: {
    minHeight: TYPEAHEAD_ROW_HEIGHT,
    paddingHorizontal: space.md,
    justifyContent: "center",
  },
  rowOn: { backgroundColor: colors.waterPale },
  // Sunlit sage — only Something else (via accentId), not every row.
  rowAccent: {
    marginHorizontal: space.xs,
    marginVertical: 2,
    borderRadius: radius.sm,
    backgroundColor: colors.softAccent,
  },
  label: {
    fontFamily: font.regular,
    fontSize: 16,
    lineHeight: 22,
    color: colors.textPrimary,
  },
  labelAccent: {
    fontFamily: font.medium,
  },
});
