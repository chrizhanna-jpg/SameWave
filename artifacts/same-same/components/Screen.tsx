import React, { useMemo } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { RippleMark } from "@/components/RippleMark";
import { SceneBackdrop } from "@/components/SceneBackdrop";
import { WaveMark } from "@/components/WaveMark";
import { sceneFor, type SceneId } from "@/data/scenes";
import { colors, layout, space } from "@/theme";

/** Minimal scroll handle — avoids RN 0.81 ScrollView ref typing quirks. */
export type ScreenScroll = {
  scrollTo: (options: { x?: number; y?: number; animated?: boolean }) => void;
};

interface Props {
  children: React.ReactNode;
  /** Lets long content scroll. Short screens should not need it. */
  scroll?: boolean;
  /** Centres the content vertically. */
  center?: boolean;
  /** Draws edge to edge, for the camera, the map and the Wave reveal. */
  bare?: boolean;
  style?: ViewStyle;
  /** Scroll handle so a screen can bring a focused field above the keyboard. */
  scrollRef?: React.MutableRefObject<ScreenScroll | null>;
  /** Extra bottom padding inside a scrolling screen (for keyboard room). */
  contentBottomPad?: number;
  /**
   * When set, replaces the default bottom padding (safe-area + space.lg +
   * contentBottomPad). Use for tab screens that clear an absolute tab bar via
   * useTabBarClearance().
   */
  reserveBottom?: number;
  onScroll?: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
  /**
   * Style 3 full-bleed backdrop. Bundled calm photo scene, home illustration,
   * a photo URI (compose), or "none" for camera / true bare photography.
   */
  scene?: SceneId | "homeIllustration" | "none";
  /** When set, the backdrop is this Ripple/Wave photo instead of a scene. */
  photoUri?: string | null;
  /** Soft palette wash over a photograph for text legibility. Default true. */
  sceneWash?: boolean;
  /**
   * Subtle repeating tiled mark pattern on the canvas (instead of a photo scene).
   * Use with scene="none" for Ripple / Waves tab backgrounds.
   */
  mark?: "ripple" | "wave";
  /**
   * Opt-in Android keyboard avoidance via KeyboardAvoidingView padding.
   * Needed in Expo Go (which ignores app.json softwareKeyboardLayoutMode).
   * Leave off for compose / other screens that already manage focus scroll.
   */
  keyboardAvoid?: boolean;
}

const MARK_TILE = 48;
/** Thinned watermark grid (~150×140) — about half as dense as before. */
const MARK_STEP_X = 150;
const MARK_STEP_Y = 140;

/** Offset staggered grid of small low-opacity marks. */
function MarkPattern({ kind }: { kind: "ripple" | "wave" }) {
  const { width, height } = useWindowDimensions();
  const tiles = useMemo(() => {
    const cols = Math.ceil(width / MARK_STEP_X) + 2;
    const rows = Math.ceil(height / MARK_STEP_Y) + 2;
    const out: { key: string; left: number; top: number }[] = [];
    for (let row = 0; row < rows; row += 1) {
      const stagger = row % 2 === 1 ? MARK_STEP_X / 2 : 0;
      for (let col = 0; col < cols; col += 1) {
        out.push({
          key: `${row}-${col}`,
          left: col * MARK_STEP_X + stagger - MARK_STEP_X,
          top: row * MARK_STEP_Y - MARK_STEP_Y / 2,
        });
      }
    }
    return out;
  }, [width, height]);

  const onDeepCanvas = kind === "ripple";

  return (
    <View style={styles.markLayer} pointerEvents="none" accessibilityElementsHidden>
      {tiles.map((tile) => (
        <View
          key={tile.key}
          style={[
            styles.markTile,
            onDeepCanvas && styles.markTileOnDeep,
            { left: tile.left, top: tile.top },
          ]}
        >
          {kind === "ripple" ? (
            <RippleMark size={MARK_TILE} animated={false} color={colors.waterMuted} />
          ) : (
            <WaveMark width={MARK_TILE} tintColor={colors.waterMuted} />
          )}
        </View>
      ))}
    </View>
  );
}

/** Style 3 canvas: full-bleed calm scene (or photo) under frosted content. */
export function Screen({
  children,
  scroll,
  center,
  bare,
  style,
  scrollRef,
  contentBottomPad,
  reserveBottom,
  onScroll,
  scene = sceneFor.home,
  photoUri,
  sceneWash = true,
  mark,
  keyboardAvoid = false,
}: Props) {
  const insets = useSafeAreaInsets();
  const padding: ViewStyle = bare
    ? {}
    : {
        paddingTop: insets.top + space.lg,
        paddingBottom:
          reserveBottom != null
            ? reserveBottom
            : insets.bottom + space.lg + (contentBottomPad ?? 0),
        paddingHorizontal: space.lg,
      };
  const column: ViewStyle = {
    width: "100%",
    maxWidth: bare ? undefined : layout.maxContentWidth,
    alignSelf: "center",
  };

  const body = scroll ? (
    <ScrollView
      ref={(node) => {
        if (!scrollRef) return;
        scrollRef.current = node
          ? { scrollTo: (options) => node.scrollTo(options) }
          : null;
      }}
      style={styles.fill}
      contentContainerStyle={[padding, column, center && styles.centerScroll, style]}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      // Default: iOS only — Android compose relies on focus scroll, not KAV.
      // keyboardAvoid: also inset on Android (Expo Go ignores adjustResize).
      automaticallyAdjustKeyboardInsets={Platform.OS === "ios" || keyboardAvoid}
      showsVerticalScrollIndicator={false}
      onScroll={onScroll}
      scrollEventThrottle={16}
    >
      {children}
    </ScrollView>
  ) : (
    <View style={[styles.fill, padding, column, center && styles.center, style]}>{children}</View>
  );

  const backdrop =
    photoUri != null && photoUri.length > 0
      ? ({ kind: "uri" as const, uri: photoUri })
      : scene === "none"
        ? ({ kind: "none" as const })
        : scene === "homeIllustration"
          ? ({ kind: "homeIllustration" as const })
          : ({ kind: "scene" as const, id: scene });

  /** Ripple / Waves mark canvases share the linen forest canvas. */
  const canvasColor = mark === "ripple" ? colors.rippleCanvas : colors.background;

  return (
    <View style={[styles.root, { backgroundColor: canvasColor }]}>
      <SceneBackdrop
        source={backdrop}
        wash={sceneWash && (backdrop.kind === "scene" || backdrop.kind === "uri")}
      />
      {/* Fallback canvas for bare/camera — theme canvas (deeper on Ripple). */}
      {backdrop.kind === "none" ? (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: canvasColor }]} />
      ) : null}
      {mark ? <MarkPattern kind={mark} /> : null}
      <KeyboardAvoidingView
        style={styles.fill}
        behavior={
          Platform.OS === "ios" || keyboardAvoid ? "padding" : undefined
        }
        keyboardVerticalOffset={Platform.OS === "ios" ? insets.top : 0}
      >
        {body}
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  fill: { flex: 1 },
  center: { justifyContent: "center", alignItems: "center" },
  centerScroll: { flexGrow: 1, justifyContent: "center", alignItems: "center" },
  markLayer: {
    ...StyleSheet.absoluteFill,
    overflow: "hidden",
  },
  /** Subtle Fern watermark — quiet on linen cream. */
  markTile: {
    position: "absolute",
    width: MARK_TILE,
    height: MARK_TILE,
    opacity: 0.1,
    alignItems: "center",
    justifyContent: "center",
  },
  /** Same quiet Fern opacity on the Ripple canvas. */
  markTileOnDeep: {
    opacity: 0.1,
  },
});
