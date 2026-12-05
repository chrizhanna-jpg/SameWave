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

/** 8pt spatial rhythm for the Sky text panel. */
const GRID = 8;
const LEFT_INSET = GRID * 4;

/** Footer strapline scale — readable on social previews (base marks: 32 / 36, text 20). */
export const SHARE_CARD_STRAPLINE_SCALE = 1.5;
const STRAPLINE_RIPPLE_MARK_SIZE = Math.round(32 * SHARE_CARD_STRAPLINE_SCALE);
const STRAPLINE_WAVE_MARK_WIDTH = Math.round(36 * SHARE_CARD_STRAPLINE_SCALE);
const STRAPLINE_FONT_SIZE = Math.round(20 * SHARE_CARD_STRAPLINE_SCALE);
const STRAPLINE_LINE_HEIGHT = Math.round(26 * SHARE_CARD_STRAPLINE_SCALE);

/**
 * Full-colour app icon lockup (wave + globe + SameWave name in the asset).
 * No separate wordmark — `BrandMark` without `withName`.
 */
const SHARE_CARD_BRAND_MARK_BASE_SIZE = 112;
const SHARE_CARD_BRAND_MARK_SCALE_PRIOR = 1.5 * 1.2;
export const SHARE_CARD_BRAND_MARK_SCALE = SHARE_CARD_BRAND_MARK_SCALE_PRIOR * 2;
export const SHARE_CARD_BRAND_MARK_SIZE = Math.round(
  SHARE_CARD_BRAND_MARK_BASE_SIZE * SHARE_CARD_BRAND_MARK_SCALE,
);
/** Square icon only — no extra Txt under the mark. */
const SHARE_CARD_LOGO_APPROX_H = SHARE_CARD_BRAND_MARK_BASE_SIZE;

/** Typography: hero closeness → topic → small place/feeling. */
const TYPE_HERO = 32;
const TYPE_HERO_LH = 40;
const TYPE_TOPIC = 28;
const TYPE_TOPIC_LH = 34;
const TYPE_CAPTION = 17;
const TYPE_CAPTION_LH = 24;
const TYPE_META = 13;
const TYPE_META_LH = 18;

const BRAND_BLUE = "#0E62D0";
const BRAND_GREEN = "#187346";
const INK = "#2A3340";
const INK_MUTED = "rgba(42, 51, 64, 0.62)";
const SKY_WASH = "#E7F3FB";
const SKY_MOTIF = "rgba(14, 98, 208, 0.07)";
const CONNECTOR = "rgba(14, 98, 208, 0.38)";

/** Approximate caption stack height for vertical centering on each photo half. */
const CAPTION_BLOCK_H = TYPE_META_LH + GRID + TYPE_TOPIC_LH + GRID + TYPE_CAPTION_LH;

type Props = {
  copy: DiscoverShareCopy;
  mineUri: string | null;
  theirsUri: string | null;
};

const TEXT_W = DISCOVER_SHARE_CARD_W - DISCOVER_SHARE_PHOTO_W;
const CONTENT_W = TEXT_W - LEFT_INSET - GRID * 2;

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
    const curve = logoWaveCurve(CONTENT_W, 56);
    const parts = [`M ${curve.start.x} ${curve.start.y}`];
    for (const c of curve.curves) {
      parts.push(`C ${c.c1.x} ${c.c1.y} ${c.c2.x} ${c.c2.y} ${c.end.x} ${c.end.y}`);
    }
    return parts.join(" ");
  }, []);

  /** Locked to the Wave join — closeness always sits level with the photo seam. */
  const PHOTO_SEAM_Y = mid;
  const closenessTop = PHOTO_SEAM_Y - TYPE_HERO_LH / 2;
  const closenessBottom = PHOTO_SEAM_Y + TYPE_HERO_LH / 2;
  const seamGap = GRID * 3;

  const topPhotoCenterY = topBox / 2;
  const bottomPhotoCenterY = mid + bottomBox / 2;
  const logoBlockBottom =
    GRID * 5 + Math.round(SHARE_CARD_LOGO_APPROX_H * SHARE_CARD_BRAND_MARK_SCALE);

  const mineAnchorY = Math.max(
    logoBlockBottom + CAPTION_BLOCK_H / 2 + GRID * 2,
    Math.min(topPhotoCenterY, closenessTop - seamGap - CAPTION_BLOCK_H / 2),
  );
  const theirsAnchorY = Math.max(
    bottomPhotoCenterY,
    closenessBottom + seamGap + CAPTION_BLOCK_H / 2,
  );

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
            transform={`translate(${LEFT_INSET}, ${PHOTO_SEAM_Y + GRID * 6})`}
            fill="none"
            stroke={SKY_MOTIF}
            strokeWidth={5}
            strokeLinecap="round"
          />
          <Path
            d={motifWave}
            transform={`translate(${LEFT_INSET + GRID * 2}, ${photoH * 0.14}) scale(0.82)`}
            fill="none"
            stroke={SKY_MOTIF}
            strokeWidth={4}
            strokeLinecap="round"
          />
        </Svg>

        <View style={styles.logoScaleOuter}>
          <View style={styles.logoScaleInner}>
            <BrandMark size={SHARE_CARD_BRAND_MARK_BASE_SIZE} style={styles.logo} />
          </View>
        </View>

        <CaptionBlock side={copy.mine} anchorY={mineAnchorY} />

        <Text style={[styles.closeness, { top: closenessTop }]}>
          {copy.closeness}
        </Text>
        <View
          style={[styles.closenessSeamTick, { top: PHOTO_SEAM_Y - 1 }]}
          pointerEvents="none"
        />

        <CaptionBlock side={copy.theirs} anchorY={theirsAnchorY} />

        <View style={styles.strapline} pointerEvents="none">
          <View style={styles.straplinePhrase}>
            <Text style={styles.straplineText}>Send a ripple</Text>
            <RippleMark
              size={STRAPLINE_RIPPLE_MARK_SIZE}
              color={colors.brandBlue}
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

function CaptionBlock({ side, anchorY }: { side: DiscoverShareSideCopy; anchorY: number }) {
  const top = anchorY - CAPTION_BLOCK_H / 2;
  const connectorTop = anchorY - top - 1;

  return (
    <View style={[styles.caption, { top }]} pointerEvents="none">
      {side.place ? <Text style={styles.place}>{side.place}</Text> : null}
      {side.topic ? <Text style={styles.topic}>{side.topic}</Text> : null}
      {side.feeling ? (
        <Text style={styles.feeling}>{`feeling ${side.feeling}`}</Text>
      ) : null}
      <View style={[styles.connector, { top: connectorTop }]} />
      <View style={[styles.connectorDot, { top: connectorTop - 3 }]} />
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
    paddingTop: GRID * 5,
    paddingLeft: LEFT_INSET,
    paddingRight: GRID * 2,
    overflow: "visible",
  },
  logoScaleOuter: {
    width: CONTENT_W / SHARE_CARD_BRAND_MARK_SCALE,
    maxWidth: CONTENT_W,
    marginBottom: GRID * 4 + SHARE_CARD_LOGO_APPROX_H * (SHARE_CARD_BRAND_MARK_SCALE - 1),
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
    left: 0,
    width: CONTENT_W,
  },
  place: {
    fontFamily: font.medium,
    fontSize: TYPE_META,
    lineHeight: TYPE_META_LH,
    letterSpacing: 1.2,
    color: INK_MUTED,
    textTransform: "uppercase",
    marginBottom: GRID,
  },
  topic: {
    fontFamily: font.bold,
    fontSize: TYPE_TOPIC,
    lineHeight: TYPE_TOPIC_LH,
    color: INK,
    marginBottom: GRID,
  },
  feeling: {
    fontFamily: font.medium,
    fontSize: TYPE_CAPTION,
    lineHeight: TYPE_CAPTION_LH,
    color: BRAND_GREEN,
  },
  connector: {
    position: "absolute",
    right: 0,
    width: GRID * 2,
    height: 2,
    backgroundColor: CONNECTOR,
  },
  connectorDot: {
    position: "absolute",
    right: -GRID,
    width: GRID,
    height: GRID,
    borderRadius: GRID / 2,
    backgroundColor: CONNECTOR,
  },
  closeness: {
    position: "absolute",
    left: 0,
    width: CONTENT_W,
    fontFamily: font.bold,
    fontSize: TYPE_HERO,
    lineHeight: TYPE_HERO_LH,
    color: BRAND_BLUE,
    zIndex: 2,
  },
  /** Visual tie from closeness copy to the photo join (same Y as `seamMidY`). */
  closenessSeamTick: {
    position: "absolute",
    left: 0,
    right: 0,
    height: 2,
    backgroundColor: CONNECTOR,
    opacity: 0.55,
  },
  strapline: {
    position: "absolute",
    left: 0,
    width: CONTENT_W,
    bottom: GRID * 5,
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "flex-start",
    alignItems: "center",
    columnGap: GRID * 2,
    rowGap: GRID * 2,
  },
  straplinePhrase: {
    flexDirection: "row",
    alignItems: "center",
    gap: GRID + GRID / 2,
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