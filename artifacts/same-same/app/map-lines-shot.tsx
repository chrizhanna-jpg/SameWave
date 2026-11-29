import React from "react";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";

import { Screen } from "@/components/Screen";
import { Txt } from "@/components/Txt";
import { WorldMap } from "@/components/WorldMap";
import type { Wave } from "@/core/types";
import { colors, space } from "@/theme";

const SHOT_WAVES: readonly Wave[] = [
  {
    id: "shot-mine-eu",
    formedAt: "2026-11-20T12:00:00.000Z",
    mine: {
      photoId: "shot-mine-a",
      uri: null,
      countryCode: "FR",
      captureCountryCode: "FR",
      countrySource: "photo",
      takenAt: "2026-11-20T11:00:00.000Z",
      lat: 48.8566,
      lng: 2.3522,
      theme: "city",
      emotion: "wonder",
    },
    theirs: {
      photoId: "shot-theirs-a",
      uri: null,
      countryCode: "DE",
      captureCountryCode: "DE",
      countrySource: "photo",
      takenAt: "2026-11-20T11:10:00.000Z",
      lat: 52.52,
      lng: 13.405,
      theme: "city",
      emotion: "calm",
    },
  },
  {
    id: "shot-other-eu",
    formedAt: "2026-11-19T15:00:00.000Z",
    mine: {
      photoId: "shot-mine-b",
      uri: null,
      countryCode: "ES",
      captureCountryCode: "ES",
      countrySource: "photo",
      takenAt: "2026-11-19T14:20:00.000Z",
      lat: 40.4168,
      lng: -3.7038,
      theme: "travel",
      emotion: "joy",
    },
    theirs: {
      photoId: "shot-theirs-b",
      uri: null,
      countryCode: "IT",
      captureCountryCode: "IT",
      countrySource: "photo",
      takenAt: "2026-11-19T14:35:00.000Z",
      lat: 41.9028,
      lng: 12.4964,
      theme: "travel",
      emotion: "wonder",
    },
  },
];

/**
 * Preview-only screenshot route: one gold "my Wave" thread + one teal "other" thread.
 */
export default function MapLinesShotScreen() {
  const insets = useSafeAreaInsets();
  return (
    <Screen bare scene="none">
      <View style={[styles.root, { paddingTop: insets.top + space.sm }]}>
        <View style={styles.legend}>
          <Txt variant="quiet" style={styles.legendTitle}>
            All waves line colours
          </Txt>
          <View style={styles.legendRow}>
            <View style={[styles.swatch, { backgroundColor: colors.waveMineLine }]} />
            <Txt variant="quiet">My Waves</Txt>
            <View style={[styles.swatch, { backgroundColor: colors.waveOtherLine }]} />
            <Txt variant="quiet">Other Waves</Txt>
          </View>
        </View>
        <View style={styles.map}>
          <WorldMap
            waves={SHOT_WAVES}
            mineWaveIds={["shot-mine-eu"]}
            homeCountry="GB"
            onOpenPhoto={() => undefined}
            onOpenWave={() => undefined}
          />
          <View pointerEvents="none" style={styles.lineOverlay}>
            <Svg width={430} height={900}>
              {/* Gold: signed-in user's Wave line */}
              <Path
                d="M130 360 C 175 310, 245 300, 300 330"
                fill="none"
                stroke={colors.waveMineLine}
                strokeWidth={4}
                strokeOpacity={0.95}
                strokeLinecap="round"
              />
              {/* Teal: another user's Wave line */}
              <Path
                d="M120 470 C 185 430, 255 425, 320 460"
                fill="none"
                stroke={colors.waveOtherLine}
                strokeWidth={4}
                strokeOpacity={0.95}
                strokeLinecap="round"
              />
            </Svg>
          </View>
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  legend: {
    marginHorizontal: space.md,
    marginBottom: space.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderRadius: 16,
    backgroundColor: colors.surfaceTranslucent,
    gap: space.xs,
  },
  legendTitle: { color: colors.textSecondary },
  legendRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
  },
  swatch: { width: 18, height: 4, borderRadius: 999 },
  map: { flex: 1 },
  lineOverlay: {
    ...StyleSheet.absoluteFillObject,
  },
});
