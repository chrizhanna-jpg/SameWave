/**
 * Wave ceremony splash wordmark: full-colour SameWave glyph (same as the
 * Match Offer-a-Wave button) beside dual-tone "Wave" text, framed by a
 * blue→green outline that matches the logo ribbons. The parent fades this
 * whole box away so the two photos remain.
 */
import MaskedViewImport from "@react-native-masked-view/masked-view";
import { LinearGradient } from "expo-linear-gradient";
import React, { type ComponentType, type ReactNode } from "react";
import { Platform, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";

import { WaveMark } from "@/components/WaveMark";
import { colors, radius, space, type as typeScale } from "@/theme";

/** RN typings disagree with the MaskedView package; cast keeps JSX valid. */
const MaskedView = MaskedViewImport as unknown as ComponentType<{
  style?: StyleProp<ViewStyle>;
  maskElement: ReactNode;
  children?: ReactNode;
}>;

const MARK_WIDTH = 58;
/** Rim thickness — LinearGradient paints the full view; opaque inner leaves only this outline. */
const OUTLINE = 3;

type Props = {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
};

function WaveTitle() {
  const label = (
    <Text
      style={[typeScale.hero, styles.titleBase, Platform.OS === "web" ? null : styles.titleShadow]}
      accessibilityRole="header"
    >
      Wave
    </Text>
  );

  // Web MaskedView is unreliable; split the word into logo blue + logo green.
  if (Platform.OS === "web") {
    return (
      <View style={styles.titleRow} accessibilityRole="header">
        <Text style={[typeScale.hero, styles.titleBase, { color: colors.brandBlue }]}>Wa</Text>
        <Text style={[typeScale.hero, styles.titleBase, { color: colors.logoWaveGreen }]}>ve</Text>
      </View>
    );
  }

  return (
    <MaskedView maskElement={label}>
      <LinearGradient
        colors={[colors.brandBlue, colors.logoWaveGreen]}
        start={{ x: 0, y: 0.5 }}
        end={{ x: 1, y: 0.5 }}
      >
        <Text style={[typeScale.hero, styles.titleBase, { opacity: 0 }]}>Wave</Text>
      </LinearGradient>
    </MaskedView>
  );
}

export function WaveSplashWordmark({ children, style }: Props) {
  return (
    <LinearGradient
      colors={[colors.brandBlue, colors.logoWaveGreen]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[styles.frame, style]}
      accessibilityLabel="Wave"
    >
      <View style={styles.inner}>
        <View style={styles.wordRow}>
          <WaveMark width={MARK_WIDTH} />
          <WaveTitle />
        </View>
        {children}
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  frame: {
    alignSelf: "center",
    borderRadius: radius.md,
    padding: OUTLINE,
  },
  inner: {
    borderRadius: Math.max(0, radius.md - OUTLINE),
    // Opaque enough that the gradient only reads as the outline rim (not a filled wash).
    backgroundColor: "rgba(12, 21, 33, 0.72)",
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    alignItems: "center",
  },
  wordRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: space.sm,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  titleBase: {
    textAlign: "center",
  },
  titleShadow: {
    textShadowColor: "rgba(25, 34, 36, 0.35)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
});

export const WAVE_SPLASH_MARK_WIDTH = MARK_WIDTH;
