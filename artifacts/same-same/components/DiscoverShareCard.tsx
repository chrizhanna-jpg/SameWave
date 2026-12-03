import React, { forwardRef } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";

import type { DiscoverShareCopy } from "@/core/discoverShare";
import { colors, font, space } from "@/theme";

type Props = {
  copy: DiscoverShareCopy;
  mineUri: string | null;
  theirsUri: string | null;
};

/**
 * Off-screen card captured for Discover share: two Wave photos side by side,
 * discovery text, SameWave mark. No names, account details, or GPS.
 */
export const DiscoverShareCard = forwardRef<View, Props>(function DiscoverShareCard(
  { copy, mineUri, theirsUri },
  ref,
) {
  return (
    <View ref={ref} style={styles.card} collapsable={false}>
      <View style={styles.photos}>
        {mineUri ? (
          <Image source={{ uri: mineUri }} style={styles.photo} contentFit="cover" />
        ) : (
          <View style={[styles.photo, styles.photoEmpty]} />
        )}
        {theirsUri ? (
          <Image source={{ uri: theirsUri }} style={styles.photo} contentFit="cover" />
        ) : (
          <View style={[styles.photo, styles.photoEmpty]} />
        )}
      </View>
      <View style={styles.copy}>
        <Text style={styles.headline}>{copy.headline}</Text>
        {copy.placeNote ? <Text style={styles.note}>{copy.placeNote}</Text> : null}
        {copy.facts ? <Text style={styles.facts}>{copy.facts}</Text> : null}
        <Text style={styles.mark}>SameWave</Text>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  card: {
    width: 360,
    backgroundColor: colors.background,
    borderRadius: 16,
    overflow: "hidden",
  },
  photos: { flexDirection: "row", height: 200 },
  photo: { flex: 1, backgroundColor: colors.matchCanvas },
  photoEmpty: { backgroundColor: colors.waterPale },
  copy: {
    paddingHorizontal: space.md,
    paddingVertical: space.md,
    gap: 4,
    alignItems: "center",
  },
  headline: {
    fontFamily: font.bold,
    fontSize: 18,
    color: colors.textPrimary,
    textAlign: "center",
  },
  note: {
    fontFamily: font.regular,
    fontSize: 14,
    color: colors.textSecondary,
    textAlign: "center",
  },
  facts: {
    fontFamily: font.regular,
    fontSize: 12,
    color: colors.textQuiet,
    textAlign: "center",
  },
  mark: {
    marginTop: space.sm,
    fontFamily: font.bold,
    fontSize: 13,
    color: colors.brandBlue,
    letterSpacing: 0.4,
  },
});
