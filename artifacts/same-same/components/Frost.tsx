import { BlurView } from "expo-blur";
import React from "react";
import {
  Platform,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";

import { colors, layout, radius } from "@/theme";

/**
 * Frosted glass fills — Forest palette at opacity.
 * Linen cream #F3EFE4, Pale moss #E6EBE0, white #FFFFFF.
 */
const FILL = {
  card: "rgba(243, 239, 228, 0.72)",
  chrome: "rgba(243, 239, 228, 0.55)",
  bar: "rgba(230, 235, 224, 0.88)",
  whiteSoft: "rgba(255, 255, 255, 0.22)",
} as const;

type Kind = "card" | "chrome" | "bar";

interface FrostProps {
  children?: React.ReactNode;
  kind?: Kind;
  style?: StyleProp<ViewStyle>;
  intensity?: number;
  /** Override palette fill (card/chrome/bar) for one-off translucency tweaks. */
  fill?: string;
  /** Override the card-only white highlight layer. */
  cardHighlight?: string;
  /** Stretch children to fill the frost (default) or center them (icon wells). */
  contentStyle?: StyleProp<ViewStyle>;
  /**
   * When false, children may paint outside the rounded frost (e.g. type-ahead
   * dropdowns). Default clips so BlurView corners stay clean.
   */
  clip?: boolean;
}

function fillFor(kind: Kind): string {
  if (kind === "chrome") return FILL.chrome;
  if (kind === "bar") return FILL.bar;
  return FILL.card;
}

/**
 * Translucent frosted panel (Calm / TIDE / Weather style).
 * BlurView where the platform supports it; always a palette fill underneath.
 */
export function Frost({
  children,
  kind = "card",
  style,
  intensity = 48,
  fill: fillOverride,
  cardHighlight,
  contentStyle,
  clip = true,
}: FrostProps) {
  const fill = fillOverride ?? fillFor(kind);
  const shape =
    kind === "card" ? styles.card : kind === "bar" ? styles.bar : styles.chrome;
  /** BlurView is empty on some Android GPUs — card uses an opaque linen fill instead. */
  const solidCardOnAndroid = Platform.OS === "android" && kind === "card";

  return (
    <View style={[shape, style, clip ? styles.clip : styles.noClip]}>
      {solidCardOnAndroid ? null : (
        <BlurView
          intensity={intensity}
          tint="light"
          {...(Platform.OS === "android" ? { blurMethod: "dimezisBlurView" as const } : null)}
          style={StyleSheet.absoluteFill}
        />
      )}
      <View
        style={[
          StyleSheet.absoluteFill,
          {
            backgroundColor: solidCardOnAndroid ? colors.surface : fill,
          },
        ]}
        pointerEvents="none"
      />
      {kind === "card" ? (
        <View
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: cardHighlight ?? FILL.whiteSoft },
          ]}
          pointerEvents="none"
        />
      ) : null}
      {children != null ? <View style={[styles.content, contentStyle]}>{children}</View> : null}
    </View>
  );
}

/** Circular frosted hit target for header / toolbar icons. */
export function FrostIconWell({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Frost
      kind="chrome"
      intensity={40}
      style={[styles.well, style]}
      contentStyle={styles.wellContent}
    >
      {children}
    </Frost>
  );
}

/**
 * Shared Match chrome disc fill — close (X) and bottom Pass / Ripple / Wave
 * buttons must use this exact value so they read as one family.
 */
export const SOFT_ICON_DISC_FILL = "rgba(255, 255, 255, 0.32)";

/**
 * Soft translucent white disc for Match action buttons over photos.
 * Perfect circle: square size, borderRadius = size/2, overflow hidden.
 * No hairline, no BlurView, no elevation (Android elevation shadows read as
 * solid polygonal / hexagon halos behind the disc).
 */
export function SoftIconDisc({
  children,
  size = 64,
  style,
}: {
  children: React.ReactNode;
  /** Outer diameter in points — width, height, and radius all derive from this. */
  size?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const diameter = Math.max(1, size);
  return (
    <View
      style={[
        {
          width: diameter,
          height: diameter,
          borderRadius: diameter / 2,
          backgroundColor: SOFT_ICON_DISC_FILL,
          overflow: "hidden",
          alignItems: "center",
          justifyContent: "center",
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: "hidden" },
  noClip: { overflow: "visible" },
  card: {
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  chrome: {
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  bar: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
  },
  content: { position: "relative" },
  well: {
    width: layout.iconButtonSize,
    height: layout.iconButtonSize,
    borderRadius: layout.iconButtonSize / 2,
  },
  wellContent: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
});
