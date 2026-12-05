import React, { forwardRef, useId, useMemo } from "react";
import { StyleSheet, Text, View } from "react-native";
import Svg, { ClipPath, Defs, Image as SvgImage, Path } from "react-native-svg";

import { BrandMark } from "@/components/BrandMark";
import { RippleMark } from "@/components/RippleMark";
import { WaveMark } from "@/components/WaveMark";

import type { DiscoverShareCopy, DiscoverShareSideCopy } from "@/core/discoverShare";
import {
  DISCOVER_SHARE_CARD_H,
  DISCOVER_SHARE_CARD_W,
  DISCOVER_SHARE_CLOSENESS_COLOR,
  DISCOVER_SHARE_FEELING_COLOR,
  DISCOVER_SHARE_PHOTO_W,
} from "@/core/discoverShare";
import {
  joinBandHeight,
  logoWaveCurve,
  seamMidY,
  seamStrokePath,
  waveClipAbove,
  waveClipBelow,
} from "@/core/waveJoin";
import { colors, font, waveJoin } from "@/theme";

/** Footer strapline scale — readable on social previews (base marks: 32 / 36, text 20). */
export const SHARE_CARD_STRAPLINE_SCALE = 1.5;
const STRAPLINE_RIPPLE_MARK_SIZE = Math.round(32 * SHARE_CARD_STRAPLINE_SCALE);
const STRAPLINE_WAVE_MARK_WIDTH = Math.round(36 * SHARE_CARD_STRAPLINE_SCALE);
const STRAPLINE_FONT_SIZE = Math.round(20 * SHARE_CARD_STRAPLINE_SCALE);
const STRAPLINE_LINE_HEIGHT = Math.round(26 * SHARE_CARD_STRAPLINE_SCALE);

/** Full logo on the share card — 1.5× the previous 112pt BrandMark (icon + wordmark). */
const SHARE_CARD_BRAND_MARK_BASE_SIZE = 112;
export const SHARE_CARD_BRAND_MARK_SCALE = 1.5;
export const SHARE_CARD_BRAND_MARK_SIZE = Math.round(
  SHARE_CARD_BRAND_MARK_BASE_SIZE * SHARE_CARD_BRAND_MARK_SCALE,
);
/** Unscaled BrandMark block height (icon + wordmark spacing). */
const SHARE_CARD_LOGO_APPROX_H = SHARE_CARD_BRAND_MARK_BASE_SIZE + 16 + 30;

type Props = {
  copy: DiscoverShareCopy;
  mineUri: string | null;
  theirsUri: string | null;
};

const TEXT_W = DISCOVER_SHARE_CARD_W - DISCOVER_SHARE_PHOTO_W;
/** Pale sky wash behind the left text panel. */
const SKY_WASH = "#E7F3FB";
const SKY_MOTIF = "rgba(14, 98, 208, 0.08)";
const INK = "#2A3340";
const CONNECTOR = "rgba(42, 51, 64, 0.35)";

/**
 * Off-screen Sky share card (1080×1350 PNG target): left pale sky panel with
 * captions + closeness, right Wave photo column joined with the app seam.
 * No names, account details, or exact location.
 */
export const DiscoverShareCard = forwardRef<View, Props>(function DiscoverShareCard(
  { copy, mineUri, theirsUri },
  ref,
) {
  const reactId = useId().replace(/:/g, "");
  const photoW = DISCOVER_SHARE_PHOTO_W;
  const photoH = DISCOVER_SHARE_CARD_H;
  const band = joinBandHeight(photoW);
  const mid = seamMidY(photoH);
  const topBox = mid + band / 2;
  const bottomBox = mid + band / 2;
  const strokeTop = mid - band / 2;

  const above = useMemo(() => waveClipAbove(photoW, topBox, band), [photoW, topBox, band]);
  const below = useMemo(() => waveClipBelow(photoW, bottomBox, band), [photoW, bottomBox, band]);
  const stroke = useMemo(
    () => seamStrokePath(photoW, photoH, band),
    [photoW, photoH, band],
  );
  const motifWave = useMemo(() => {
    const curve = logoWaveCurve(TEXT_W - 48, 56);
    const parts = [`M ${curve.start.x} ${curve.start.y}`];
    for (const c of curve.curves) {
      parts.push(`C ${c.c1.x} ${c.c1.y} ${c.c2.x} ${c.c2.y} ${c.end.x} ${c.end.y}`);
    }
    return parts.join(" ");
  }, []);

  const topMidY = mid / 2;
  const bottomMidY = mid + (photoH - mid) / 2;
  const logoBlockBottom =
    36 + Math.round(SHARE_CARD_LOGO_APPROX_H * SHARE_CARD_BRAND_MARK_SCALE);
  const mineCaptionTop = Math.max(topMidY - 70, logoBlockBottom + 14);

  return (
    <View ref={ref} style={styles.card} collapsable={false}>
      <View style={styles.textPanel}>
        <Svg
          width={TEXT_W}
          height={photoH}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        >
          <Path
            d={motifWave}
            transform={`translate(24, ${photoH * 0.52})`}
            fill="none"
            stroke={SKY_MOTIF}
            strokeWidth={6}
            strokeLinecap="round"
          />
          <Path
            d={motifWave}
            transform={`translate(40, ${photoH * 0.12}) scale(0.85)`}
            fill="none"
            stroke={SKY_MOTIF}
            strokeWidth={5}
            strokeLinecap="round"
          />
        </Svg>

        <View style={styles.logoScaleOuter}>
          <View style={styles.logoScaleInner}>
            <BrandMark size={SHARE_CARD_BRAND_MARK_BASE_SIZE} withName style={styles.logo} />
          </View>
        </View>

        <CaptionBlock
          side={copy.mine}
          style={{ top: mineCaptionTop, right: 28 }}
          connectorY={topMidY}
        />

        <Text style={[styles.closeness, { top: mid - 22 }]}>{copy.closeness}</Text>

        <CaptionBlock
          side={copy.theirs}
          style={{ top: bottomMidY - 70, right: 28 }}
          connectorY={bottomMidY}
        />

        <View style={styles.strapline} pointerEvents="none">
          <View style={styles.straplinePhrase}>
            <Text style={styles.straplineText}>Send a ripple</Text>
            <RippleMark
              size={STRAPLINE_RIPPLE_MARK_SIZE}
              color={colors.waterMuted}
              animated={false}
            />
          </View>
          <View style={styles.straplinePhrase}>
            <Text style={styles.straplineText}>catch a wave</Text>
            <WaveMark width={STRAPLINE_WAVE_MARK_WIDTH} />
          </View>
        </View>
      </View>

      <View style={styles.photoColumn}>
        <View style={[styles.bottomBox, { height: bottomBox }]}>
          {theirsUri ? (
            <ClippedSharePhoto
              uri={theirsUri}
              width={photoW}
              height={bottomBox}
              clipPathId={`share-below-${reactId}`}
              clipD={below}
            />
          ) : (
            <View style={styles.photoEmpty} />
          )}
        </View>
        <View style={[styles.topBox, { height: topBox }]}>
          {mineUri ? (
            <ClippedSharePhoto
              uri={mineUri}
              width={photoW}
              height={topBox}
              clipPathId={`share-above-${reactId}`}
              clipD={above}
            />
          ) : (
            <View style={styles.photoEmpty} />
          )}
        </View>
        <View style={[styles.strokeWrap, { top: strokeTop, height: band }]} pointerEvents="none">
          <Svg
            width={photoW}
            height={photoH}
            style={{ position: "absolute", top: -strokeTop, left: 0 }}
          >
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
    </View>
  );
});

function CaptionBlock({
  side,
  style,
  connectorY,
}: {
  side: DiscoverShareSideCopy;
  style: { top: number; right: number };
  connectorY: number;
}) {
  return (
    <View style={[styles.caption, style]} pointerEvents="none">
      {side.place ? <Text style={styles.place}>{side.place}</Text> : null}
      {side.topic ? <Text style={styles.topic}>{side.topic}</Text> : null}
      {side.feeling ? (
        <Text style={styles.feeling}>{`feeling ${side.feeling}`}</Text>
      ) : null}
      <View style={[styles.connector, { top: connectorY - style.top }]} />
      <View style={[styles.connectorDot, { top: connectorY - style.top - 3 }]} />
    </View>
  );
}

function ClippedSharePhoto({
  uri,
  width,
  height,
  clipPathId,
  clipD,
}: {
  uri: string;
  width: number;
  height: number;
  clipPathId: string;
  clipD: string;
}) {
  return (
    <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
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

const styles = StyleSheet.create({
  card: {
    width: DISCOVER_SHARE_CARD_W,
    height: DISCOVER_SHARE_CARD_H,
    flexDirection: "row",
    backgroundColor: SKY_WASH,
    overflow: "hidden",
  },
  textPanel: {
    width: TEXT_W,
    height: DISCOVER_SHARE_CARD_H,
    backgroundColor: SKY_WASH,
    paddingTop: 36,
    paddingHorizontal: 28,
    overflow: "visible",
  },
  logoScaleOuter: {
    width: (TEXT_W - 56) / SHARE_CARD_BRAND_MARK_SCALE,
    maxWidth: TEXT_W - 56,
    marginBottom: 12 + SHARE_CARD_LOGO_APPROX_H * (SHARE_CARD_BRAND_MARK_SCALE - 1),
    overflow: "visible",
  },
  logoScaleInner: {
    transform: [{ scale: SHARE_CARD_BRAND_MARK_SCALE }],
    transformOrigin: "top left",
    alignSelf: "flex-start",
  },
  logo: {
    alignSelf: "flex-start",
    maxWidth: "100%",
  },
  caption: {
    position: "absolute",
    left: 28,
    right: 28,
    maxWidth: TEXT_W - 56,
  },
  place: {
    fontFamily: font.medium,
    fontSize: 18,
    lineHeight: 22,
    letterSpacing: 1.4,
    color: INK,
    textTransform: "uppercase",
    marginBottom: 6,
  },
  topic: {
    fontFamily: font.bold,
    fontSize: 36,
    lineHeight: 42,
    color: INK,
    marginBottom: 6,
  },
  feeling: {
    fontFamily: font.medium,
    fontSize: 22,
    lineHeight: 28,
    color: DISCOVER_SHARE_FEELING_COLOR,
  },
  connector: {
    position: "absolute",
    right: -28,
    width: 28,
    height: StyleSheet.hairlineWidth * 2,
    backgroundColor: CONNECTOR,
  },
  connectorDot: {
    position: "absolute",
    right: -34,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: CONNECTOR,
  },
  closeness: {
    position: "absolute",
    left: 28,
    right: 28,
    fontFamily: font.bold,
    fontSize: 26,
    lineHeight: 32,
    color: DISCOVER_SHARE_CLOSENESS_COLOR,
  },
  strapline: {
    position: "absolute",
    left: 20,
    right: 20,
    bottom: 32,
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    alignItems: "center",
    columnGap: 14,
    rowGap: 12,
    maxWidth: TEXT_W - 40,
    alignSelf: "center",
  },
  straplinePhrase: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flexShrink: 0,
  },
  straplineText: {
    fontFamily: font.bold,
    fontSize: STRAPLINE_FONT_SIZE,
    lineHeight: STRAPLINE_LINE_HEIGHT,
    color: INK,
  },
  photoColumn: {
    width: DISCOVER_SHARE_PHOTO_W,
    height: DISCOVER_SHARE_CARD_H,
    backgroundColor: "#000000",
    overflow: "hidden",
  },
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
  strokeWrap: {
    position: "absolute",
    left: 0,
    right: 0,
    zIndex: 3,
    overflow: "visible",
  },
  photoEmpty: {
    flex: 1,
    backgroundColor: "#1a1a1a",
  },
});
