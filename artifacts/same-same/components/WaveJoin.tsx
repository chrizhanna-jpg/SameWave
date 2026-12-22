import MaskedViewImport from "@react-native-masked-view/masked-view";
import type { ImageSource } from "expo-image";
import React, { useEffect, useId, useMemo, useState, type ComponentType } from "react";
import {
  Animated,
  Platform,
  StyleSheet,
  View,
  type StyleProp,
  type ViewProps,
  type ViewStyle,
} from "react-native";
import Svg, { ClipPath, Defs, Image as SvgImage, Path } from "react-native-svg";

/** RN 0.88 typings disagree with the MaskedView package; cast keeps JSX valid. */
const MaskedView = MaskedViewImport as unknown as ComponentType<
  ViewProps & {
    style?: StyleProp<ViewStyle>;
    maskElement?: React.ReactElement;
  }
>;

import { Photo } from "@/components/Photo";
import {
  BOTTOM_CURRENT_LAYER_KEY,
  BOTTOM_OUTGOING_LAYER_KEY,
} from "@/core/matchSkipFlash";
import {
  joinBandHeight,
  seamMidY,
  seamStrokePath,
  waveClipAbove,
  waveClipBelow,
} from "@/core/waveJoin";
import { colors, waveJoin } from "@/theme";

interface PhotoSide {
  uri: string | null;
  /** Bundled / on-device Image source — prefer over network ownPhotoId. */
  localSource?: ImageSource | number | null;
  ownPhotoId?: string;
  /** Stable id for expo-image recycling — clears stale bitmaps on change. */
  recyclingKey?: string | null;
  accessibilityLabel?: string;
  /** Soft→sharp load (Wave reveal / Match candidate). */
  blurIn?: boolean;
  /** Override soft-hold before snap-sharp when blurIn is set. */
  blurInHoldMs?: number;
  /**
   * Opt-in deck-preview placeholder + overlapping soft hold.
   * Off on the Pass outgoing layer.
   */
  blurPreview?: boolean;
  inlinePreviewUri?: string | null;
  previewCrossfadeMs?: number;
  /** Static soft focus for this side only (overrides blurIn once set). */
  blurRadius?: number;
  /** Suppress "Unavailable" — Match uses quiet dark placeholders. */
  quiet?: boolean;
  /** Soft frame ready (blurIn) — Match Pass morph. */
  onSoftReady?: () => void;
  /** Opacity 0 until onLoad — Ripples-received top must not flash a prior bitmap. */
  holdUntilLoad?: boolean;
  priority?: "low" | "normal" | "high";
  /** Match uses dark so loading placeholders are not pale-moss white. */
  canvas?: "light" | "dark";
}

function sideRecyclingKey(side: PhotoSide): string | null {
  return side.recyclingKey || side.ownPhotoId || side.uri || null;
}

interface Props {
  /** Full screen width in points (seed; live size comes from onLayout). */
  width: number;
  /** Full screen height in points (seed; live size comes from onLayout). */
  height: number;
  /** Top photograph (yours). */
  top: PhotoSide;
  /** Bottom photograph (theirs). */
  bottom: PhotoSide;
  /**
   * Previous bottom photo kept under the incoming one during Match Pass —
   * prevents the black quiet placeholder from flashing through.
   */
  bottomOutgoing?: PhotoSide | null;
  /** Opacity of `bottomOutgoing` (1 → 0 during morph). */
  bottomOutgoingOpacity?: Animated.Value | number;
  blurRadius?: number;
  /**
   * Full-bleed fill behind both photos. Match passes black so the first paint
   * is not pale moss (Chris: "a lot of white" on first matching attempt).
   */
  canvasColor?: string;
}

/**
 * Two photographs meet on one shared logo curve. Absolute-fills the parent and
 * measures itself so a short Dimensions height cannot leave a black band under
 * the photos — clips and stroke stay aligned to the live box.
 */
export function WaveJoin({
  width: widthProp,
  height: heightProp,
  top,
  bottom,
  bottomOutgoing = null,
  bottomOutgoingOpacity = 1,
  blurRadius,
  canvasColor = colors.surface,
}: Props) {
  const reactId = useId().replace(/:/g, "");
  const [box, setBox] = useState({ width: widthProp, height: heightProp });
  useEffect(() => {
    setBox((prev) =>
      prev.width === widthProp && prev.height === heightProp
        ? prev
        : { width: widthProp, height: heightProp },
    );
  }, [widthProp, heightProp]);
  const { width, height } = box;
  const band = joinBandHeight(width);
  const mid = seamMidY(height);
  const topBox = mid + band / 2;
  const bottomBox = mid + band / 2;
  const strokeTop = mid - band / 2;

  const above = useMemo(() => waveClipAbove(width, topBox, band), [width, topBox, band]);
  const below = useMemo(() => waveClipBelow(width, bottomBox, band), [width, bottomBox, band]);
  // Full-screen stroke path — identical curve the clips hug.
  const stroke = useMemo(() => seamStrokePath(width, height, band), [width, height, band]);

  if (width <= 0 || height <= 0) {
    return (
      <View
        style={[styles.root, styles.fill, { backgroundColor: canvasColor }]}
        onLayout={(event) => {
          const { width: w, height: h } = event.nativeEvent.layout;
          if (w < 1 || h < 1) return;
          setBox((prev) => (prev.width === w && prev.height === h ? prev : { width: w, height: h }));
        }}
      />
    );
  }

  // SVG clip can't animate blurIn / static blur — MaskedView + Photo does on
  // native. On web, @react-native-masked-view's stub only mounts maskElement
  // (white Path) and drops children, so use ClippedSvgPhoto only when the side
  // does not need Photo (no soft blur-in / static blur / local / own id).
  // Never skip Photo when blurIn is set: Match Pass onSoftReady depends on it,
  // including sample/inbox uri photos on web preview.
  const bottomNeedsPhoto = Boolean(
    blurRadius ||
      bottom.blurRadius ||
      bottom.blurIn ||
      bottom.blurPreview ||
      bottom.holdUntilLoad ||
      bottom.localSource != null ||
      bottom.ownPhotoId ||
      !bottom.uri,
  );
  const topNeedsPhoto = Boolean(
    blurRadius ||
      top.blurRadius ||
      top.blurIn ||
      top.blurPreview ||
      top.holdUntilLoad ||
      top.localSource != null ||
      top.ownPhotoId ||
      !top.uri,
  );
  const bottomUseSvg = Boolean(bottom.uri) && !bottomNeedsPhoto;
  const topUseSvg = Boolean(top.uri) && !topNeedsPhoto;

  const topCanvas = top.canvas ?? (canvasColor === colors.matchCanvas ? "dark" : "light");
  const bottomCanvas =
    bottom.canvas ?? (canvasColor === colors.matchCanvas ? "dark" : "light");

  return (
    <View
      style={[styles.root, styles.fill, { backgroundColor: canvasColor }]}
      pointerEvents="box-none"
      onLayout={(event) => {
        const { width: w, height: h } = event.nativeEvent.layout;
        if (w < 1 || h < 1) return;
        setBox((prev) => (prev.width === w && prev.height === h ? prev : { width: w, height: h }));
      }}
    >
      <View style={[styles.bottomBox, { height: bottomBox }]}>
        <Animated.View
          key={BOTTOM_OUTGOING_LAYER_KEY}
          style={[
            styles.outgoingLayer,
            { opacity: bottomOutgoing ? bottomOutgoingOpacity : 0 },
          ]}
          pointerEvents="none"
        >
          {bottomOutgoing ? (
            Platform.OS === "web" ? (
              <Photo
                uri={bottomOutgoing.uri}
                localSource={bottomOutgoing.localSource}
                ownPhotoId={bottomOutgoing.ownPhotoId}
                recyclingKey={sideRecyclingKey(bottomOutgoing)}
                blurRadius={bottomOutgoing.blurRadius ?? blurRadius}
                blurIn={false}
                blurPreview={bottomOutgoing.blurPreview}
                inlinePreviewUri={bottomOutgoing.inlinePreviewUri}
                previewCrossfadeMs={bottomOutgoing.previewCrossfadeMs}
                quiet={bottomOutgoing.quiet}
                canvas={bottomOutgoing.canvas ?? bottomCanvas}
                style={styles.photo}
                accessibilityLabel={bottomOutgoing.accessibilityLabel}
              />
            ) : (
              <MaskedClip width={width} height={bottomBox} clipD={below}>
                <Photo
                  uri={bottomOutgoing.uri}
                  localSource={bottomOutgoing.localSource}
                  ownPhotoId={bottomOutgoing.ownPhotoId}
                  recyclingKey={sideRecyclingKey(bottomOutgoing)}
                  blurRadius={bottomOutgoing.blurRadius ?? blurRadius}
                  blurIn={false}
                  blurPreview={bottomOutgoing.blurPreview}
                  inlinePreviewUri={bottomOutgoing.inlinePreviewUri}
                  previewCrossfadeMs={bottomOutgoing.previewCrossfadeMs}
                  quiet={bottomOutgoing.quiet}
                  canvas={bottomOutgoing.canvas ?? bottomCanvas}
                  style={styles.photo}
                  accessibilityLabel={bottomOutgoing.accessibilityLabel}
                />
              </MaskedClip>
            )
          ) : null}
        </Animated.View>
        {bottomUseSvg && bottom.uri ? (
          <ClippedSvgPhoto
            key={BOTTOM_CURRENT_LAYER_KEY}
            uri={bottom.uri}
            width={width}
            height={bottomBox}
            clipPathId={`wave-below-${reactId}`}
            clipD={below}
            accessibilityLabel={bottom.accessibilityLabel}
          />
        ) : Platform.OS === "web" ? (
          // MaskedView web stub paints only the white mask — show Photo unclipped.
          <Photo
            key={BOTTOM_CURRENT_LAYER_KEY}
            uri={bottom.uri}
            localSource={bottom.localSource}
            ownPhotoId={bottom.ownPhotoId}
            recyclingKey={sideRecyclingKey(bottom)}
            blurRadius={bottom.blurRadius ?? blurRadius}
            blurIn={(bottom.blurRadius ?? blurRadius ?? 0) > 0 ? false : bottom.blurIn}
            blurInHoldMs={bottom.blurInHoldMs}
            blurPreview={bottom.blurPreview}
            inlinePreviewUri={bottom.inlinePreviewUri}
            previewCrossfadeMs={bottom.previewCrossfadeMs}
            holdUntilLoad={bottom.holdUntilLoad}
            priority={bottom.priority}
            quiet={bottom.quiet}
            canvas={bottomCanvas}
            onSoftReady={bottom.onSoftReady}
            style={styles.photo}
            accessibilityLabel={bottom.accessibilityLabel}
          />
        ) : (
          <MaskedClip
            key={BOTTOM_CURRENT_LAYER_KEY}
            width={width}
            height={bottomBox}
            clipD={below}
          >
            <Photo
              uri={bottom.uri}
              localSource={bottom.localSource}
              ownPhotoId={bottom.ownPhotoId}
              recyclingKey={sideRecyclingKey(bottom)}
              blurRadius={bottom.blurRadius ?? blurRadius}
              blurIn={(bottom.blurRadius ?? blurRadius ?? 0) > 0 ? false : bottom.blurIn}
              blurInHoldMs={bottom.blurInHoldMs}
              blurPreview={bottom.blurPreview}
              inlinePreviewUri={bottom.inlinePreviewUri}
              previewCrossfadeMs={bottom.previewCrossfadeMs}
              holdUntilLoad={bottom.holdUntilLoad}
              priority={bottom.priority}
              quiet={bottom.quiet}
              canvas={bottomCanvas}
              onSoftReady={bottom.onSoftReady}
              style={styles.photo}
              accessibilityLabel={bottom.accessibilityLabel}
            />
          </MaskedClip>
        )}
      </View>

      <View style={[styles.topBox, { height: topBox }]}>
        {topUseSvg && top.uri ? (
          <ClippedSvgPhoto
            uri={top.uri}
            width={width}
            height={topBox}
            clipPathId={`wave-above-${reactId}`}
            clipD={above}
            accessibilityLabel={top.accessibilityLabel}
          />
        ) : Platform.OS === "web" ? (
          <Photo
            uri={top.uri}
            localSource={top.localSource}
            ownPhotoId={top.ownPhotoId}
            recyclingKey={sideRecyclingKey(top)}
            blurRadius={top.blurRadius ?? blurRadius}
            blurIn={(top.blurRadius ?? blurRadius ?? 0) > 0 ? false : top.blurIn}
            blurInHoldMs={top.blurInHoldMs}
            blurPreview={top.blurPreview}
            inlinePreviewUri={top.inlinePreviewUri}
            holdUntilLoad={top.holdUntilLoad}
            priority={top.priority}
            quiet={top.quiet}
            canvas={topCanvas}
            style={styles.photo}
            accessibilityLabel={top.accessibilityLabel}
          />
        ) : (
          <MaskedClip width={width} height={topBox} clipD={above}>
            <Photo
              uri={top.uri}
              localSource={top.localSource}
              ownPhotoId={top.ownPhotoId}
              recyclingKey={sideRecyclingKey(top)}
              blurRadius={top.blurRadius ?? blurRadius}
              blurIn={(top.blurRadius ?? blurRadius ?? 0) > 0 ? false : top.blurIn}
              blurInHoldMs={top.blurInHoldMs}
              blurPreview={top.blurPreview}
              inlinePreviewUri={top.inlinePreviewUri}
              holdUntilLoad={top.holdUntilLoad}
              priority={top.priority}
              quiet={top.quiet}
              canvas={topCanvas}
              style={styles.photo}
              accessibilityLabel={top.accessibilityLabel}
            />
          </MaskedClip>
        )}
      </View>

      {/* Stroke in the same screen coords as the shared seam path. */}
      <View style={[styles.strokeWrap, { top: strokeTop, height: band }]} pointerEvents="none">
        <Svg width={width} height={height} style={{ position: "absolute", top: -strokeTop, left: 0 }}>
          <Path
            d={stroke}
            fill="none"
            stroke={waveJoin.shadow}
            strokeWidth={waveJoin.shadowWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity={0.55}
          />
          <Path
            d={stroke}
            fill="none"
            stroke={waveJoin.stroke}
            strokeWidth={waveJoin.strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      </View>
    </View>
  );
}

function ClippedSvgPhoto({
  uri,
  width,
  height,
  clipPathId,
  clipD,
  accessibilityLabel,
}: {
  uri: string;
  width: number;
  height: number;
  clipPathId: string;
  clipD: string;
  accessibilityLabel?: string;
}) {
  return (
    <Svg
      key={uri}
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      accessibilityLabel={accessibilityLabel}
    >
      <Defs>
        <ClipPath id={clipPathId}>
          <Path d={clipD} />
        </ClipPath>
      </Defs>
      <SvgImage
        href={{ uri }}
        x={0}
        y={0}
        width={width}
        height={height}
        preserveAspectRatio="xMidYMid slice"
        clipPath={`url(#${clipPathId})`}
      />
    </Svg>
  );
}

function MaskedClip({
  width,
  height,
  clipD,
  children,
}: {
  width: number;
  height: number;
  clipD: string;
  children: React.ReactNode;
}) {
  return (
    <MaskedView
      style={{ width, height }}
      maskElement={
        <View
          // Android needs collapsable={false} for MaskedView; on web it becomes an invalid DOM attr.
          {...(Platform.OS === "web" ? null : { collapsable: false })}
          style={{ width, height, backgroundColor: "transparent" }}
        >
          <Svg width={width} height={height}>
            <Path d={clipD} fill="#FFFFFF" />
          </Svg>
        </View>
      }
    >
      <View style={{ width, height }}>{children}</View>
    </MaskedView>
  );
}

const styles = StyleSheet.create({
  root: { overflow: "hidden" },
  fill: {
    ...StyleSheet.absoluteFill,
  },
  photo: { width: "100%", height: "100%", borderRadius: 0 },
  topBox: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    overflow: "hidden",
  },
  bottomBox: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    overflow: "hidden",
  },
  outgoingLayer: {
    ...StyleSheet.absoluteFill,
    zIndex: 1,
  },
  strokeWrap: {
    position: "absolute",
    left: 0,
    right: 0,
    zIndex: 3,
    overflow: "visible",
  },
});
