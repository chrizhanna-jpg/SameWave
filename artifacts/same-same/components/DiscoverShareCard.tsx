import React, { forwardRef, useId, useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import Svg, { ClipPath, Defs, Image as SvgImage, Path } from "react-native-svg";

import { BrandMark } from "@/components/BrandMark";
import { RippleMark } from "@/components/RippleMark";
import { WaveMark } from "@/components/WaveMark";

import type { DiscoverShareCopy, DiscoverShareSideCopy } from "@/core/discoverShare";
import {
  DISCOVER_SHARE_CARD_H,
  DISCOVER_SHARE_CARD_W,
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
const LEFT_INSET = GRID * 6;
/** Caption stacks sit one grid step further in than logo/closeness/strapline. */
const CAPTION_EXTRA_INDENT = GRID * 2;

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
const SHARE_CARD_BRAND_MARK_SCALE_PRIOR = 1.5 * 1.2 * 2;
/** Target 1.3× prior 3.6×; clamp to column width + seam clearance. */
const SHARE_CARD_BRAND_MARK_SCALE_TARGET = SHARE_CARD_BRAND_MARK_SCALE_PRIOR * 1.3;
const TEXT_W = DISCOVER_SHARE_CARD_W - DISCOVER_SHARE_PHOTO_W;
const SHARE_CARD_BRAND_MARK_SCALE_MAX =
  TEXT_W / SHARE_CARD_BRAND_MARK_BASE_SIZE;
export const SHARE_CARD_BRAND_MARK_SCALE = Math.min(
  SHARE_CARD_BRAND_MARK_SCALE_TARGET,
  SHARE_CARD_BRAND_MARK_SCALE_MAX,
  4.31,
);
export const SHARE_CARD_BRAND_MARK_SIZE = Math.round(
  SHARE_CARD_BRAND_MARK_BASE_SIZE * SHARE_CARD_BRAND_MARK_SCALE,
);
const SHARE_CARD_LOGO_APPROX_H = SHARE_CARD_BRAND_MARK_BASE_SIZE;

/** Longest kinship line on the card — single-line hero must fit `CONTENT_W`. */
export const SHARE_CARD_CLOSENESS_LONGEST = "Same quarter. Same continent.";
const TYPE_HERO = 30;
const TYPE_HERO_LH = 36;
const TYPE_HERO_MIN = 26;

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

const FEELING_UNDERLINE_H = 14;
/** Location → topic → feeling title + wave base; centred on each photo half. */
const CAPTION_BLOCK_H =
  TYPE_META_LH +
  GRID +
  TYPE_TOPIC_LH +
  GRID +
  TYPE_CAPTION_LH +
  GRID +
  FEELING_UNDERLINE_H;

type Props = {
  copy: DiscoverShareCopy;
  mineUri: string | null;
  theirsUri: string | null;
};

const CONTENT_W = TEXT_W - LEFT_INSET - GRID * 2;
const CAPTION_CONTENT_W = CONTENT_W - CAPTION_EXTRA_INDENT;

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

  /** Closeness copy only — no rules, ticks, or connectors on the left at the seam. */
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
        <View style={styles.logoRow}>
          <View style={styles.logoScaleOuter}>
            <View style={styles.logoScaleInner}>
              <BrandMark size={SHARE_CARD_BRAND_MARK_BASE_SIZE} style={styles.logo} />
            </View>
          </View>
        </View>

        <CaptionPhotoStack side={copy.mine} anchorY={mineAnchorY} />

        <Text
          style={[styles.closeness, { top: closenessTop }]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={TYPE_HERO_MIN / TYPE_HERO}
        >
          {copy.closeness}
        </Text>

        <CaptionPhotoStack side={copy.theirs} anchorY={theirsAnchorY} />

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

function captionMotifPath(width: number): string {
  const curve = logoWaveCurve(width, 36);
  const parts = [`M ${curve.start.x} ${curve.start.y}`];
  for (const c of curve.curves) {
    parts.push(`C ${c.c1.x} ${c.c1.y} ${c.c2.x} ${c.c2.y} ${c.end.x} ${c.end.y}`);
  }
  return parts.join(" ");
}

function FeelingWaveUnderline({ width }: { width: number }) {
  const w = Math.max(GRID * 4, Math.round(width));
  const d = useMemo(() => captionMotifPath(w), [w]);
  return (
    <Svg width={w} height={FEELING_UNDERLINE_H} pointerEvents="none">
      <Path d={d} fill="none" stroke={SKY_MOTIF} strokeWidth={3} strokeLinecap="round" />
    </Svg>
  );
}

/**
 * One photo's left caption: location, topic, feeling (top → bottom), wave base underline.
 */
function CaptionPhotoStack({ side, anchorY }: { side: DiscoverShareSideCopy; anchorY: number }) {
  const top = anchorY - CAPTION_BLOCK_H / 2;
  const [stackWidth, setStackWidth] = useState(0);
  const hasStack = Boolean(side.place || side.topic || side.feeling);

  return (
    <View style={[styles.caption, { top }]} pointerEvents="none">
      {hasStack ? (
        <View
          style={styles.captionStack}
          onLayout={(event) => {
            const next = Math.round(event.nativeEvent.layout.width);
            if (next > 0 && next !== stackWidth) setStackWidth(next);
          }}
        >
          {side.place ? <Text style={styles.location}>{side.place}</Text> : null}
          {side.topic ? <Text style={styles.topic}>{side.topic}</Text> : null}
          {side.feeling ? (
            <Text style={styles.feeling}>{`feeling ${side.feeling}`}</Text>
          ) : null}
          {side.feeling && stackWidth > 0 ? (
            <FeelingWaveUnderline width={stackWidth} />
          ) : null}
        </View>
      ) : null}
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
  logoRow: {
    width: TEXT_W,
    marginLeft: -LEFT_INSET,
    alignItems: "center",
    marginBottom:
      GRID * 4 + SHARE_CARD_LOGO_APPROX_H * (SHARE_CARD_BRAND_MARK_SCALE - 1),
    overflow: "visible",
  },
  logoScaleOuter: {
    width: SHARE_CARD_BRAND_MARK_BASE_SIZE,
    overflow: "visible",
  },
  logoScaleInner: {
    transform: [{ scale: SHARE_CARD_BRAND_MARK_SCALE }],
    transformOrigin: "top center",
    alignSelf: "center",
  },
  logo: {
    alignSelf: "center",
  },
  caption: {
    position: "absolute",
    left: CAPTION_EXTRA_INDENT,
    width: CAPTION_CONTENT_W,
  },
  captionStack: {
    alignSelf: "flex-start",
    maxWidth: "100%",
  },
  location: {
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
    fontFamily: font.bold,
    fontSize: TYPE_CAPTION,
    lineHeight: TYPE_CAPTION_LH,
    color: BRAND_GREEN,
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