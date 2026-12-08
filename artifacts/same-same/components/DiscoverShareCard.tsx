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
  DISCOVER_SHARE_HOME_TAGLINE,
  DISCOVER_SHARE_PHOTO_W,
  SHARE_CARD_CLOSENESS_LONGEST,
  shareCardClosenessFontSize,
  SHARE_CARD_STRAPLINE_FONT_SIZE,
  shareCardHomeTaglineFontSize,
  shareCardIconVisibleMetrics,
} from "@/core/discoverShare";

export { SHARE_CARD_CLOSENESS_LONGEST, shareCardClosenessFontSize };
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
/** Shared left edge for captions, closeness, strapline, and wave motifs (~48px from column edge). */
const TEXT_BLOCK_LEFT = GRID * 6;
const RIGHT_INSET = GRID * 2;

/** Footer strapline scale — readable on social previews (base marks: 32 / 36, text 20). */
export const SHARE_CARD_STRAPLINE_SCALE = 1.5;
const STRAPLINE_MARK_UI_BOOST = 1.25;
const STRAPLINE_RIPPLE_MARK_SIZE = Math.round(
  32 * SHARE_CARD_STRAPLINE_SCALE * STRAPLINE_MARK_UI_BOOST,
);
const STRAPLINE_WAVE_MARK_WIDTH = Math.round(
  36 * SHARE_CARD_STRAPLINE_SCALE * STRAPLINE_MARK_UI_BOOST,
);
const STRAPLINE_FONT_SIZE = SHARE_CARD_STRAPLINE_FONT_SIZE;
const STRAPLINE_LINE_HEIGHT = Math.round(26 * SHARE_CARD_STRAPLINE_SCALE);

/**
 * Full-colour app icon lockup (wave + globe + SameWave name in the asset).
 * No separate wordmark — `BrandMark` without `withName`.
 */
const SHARE_CARD_BRAND_MARK_BASE_SIZE = 112;
const SHARE_CARD_BRAND_MARK_SCALE_PRIOR = 1.5 * 1.2;
/** Fixed 3.6× lockup — centred in the left column, not width-clamped larger. */
export const SHARE_CARD_BRAND_MARK_SCALE = SHARE_CARD_BRAND_MARK_SCALE_PRIOR * 2;
const TEXT_W = DISCOVER_SHARE_CARD_W - DISCOVER_SHARE_PHOTO_W;
export const SHARE_CARD_BRAND_MARK_SIZE = Math.round(
  SHARE_CARD_BRAND_MARK_BASE_SIZE * SHARE_CARD_BRAND_MARK_SCALE,
);
/** Fixed gap from the card top to the visible (opaque) icon top edge. */
export const SHARE_CARD_HEADER_TOP_GAP = GRID * 2;
/** ~8px under the visible icon bottom edge. */
const SHARE_CARD_LOGO_TO_TAGLINE_GAP = GRID;
const SHARE_CARD_TAGLINE_TO_CAPTION_GAP = GRID * 3;
const SHARE_CARD_CAPTION_WAVE_TO_CLOSENESS_GAP = GRID * 3;
/** Nudge the top caption stack down toward the tagline–closeness band. */
const SHARE_CARD_MINE_CAPTION_SHIFT = GRID * 6;

const TYPE_HERO = 30;
const TYPE_HERO_LH = 36;
const TYPE_HERO_MIN = 22;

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

/** Original left-panel faint wave motif (curve band + stroke) — reused under each caption. */
export const SHARE_CARD_WAVE_MOTIF_BAND = 56;
const SHARE_CARD_WAVE_MOTIF_STROKE = 5;
/** Location → topic → feeling + wave base; centred on each photo half. */
const CAPTION_BLOCK_H =
  TYPE_META_LH +
  GRID +
  TYPE_TOPIC_LH +
  GRID +
  TYPE_CAPTION_LH +
  GRID +
  SHARE_CARD_WAVE_MOTIF_BAND;

type Props = {
  copy: DiscoverShareCopy;
  mineUri: string | null;
  theirsUri: string | null;
};

const TEXT_BLOCK_WIDTH = TEXT_W - TEXT_BLOCK_LEFT - RIGHT_INSET;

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

  const closenessFontSize = useMemo(
    () => shareCardClosenessFontSize(copy.closeness, TEXT_BLOCK_WIDTH),
    [copy.closeness],
  );
  const closenessLineHeight = Math.round(closenessFontSize * 1.2);
  const secondsFontSize = Math.max(14, Math.round(closenessFontSize * 0.55));
  const secondsLineHeight = Math.round(secondsFontSize * 1.25);
  const secondsGap = copy.secondsBetweenLine ? secondsLineHeight + GRID : 0;

  const iconVisible = useMemo(
    () =>
      shareCardIconVisibleMetrics(
        SHARE_CARD_BRAND_MARK_BASE_SIZE,
        SHARE_CARD_BRAND_MARK_SCALE,
      ),
    [],
  );

  const visibleIconBottomY =
    SHARE_CARD_HEADER_TOP_GAP -
    iconVisible.visibleTopTrim +
    iconVisible.visibleBottomInLockup;

  /** Closeness copy only — no rules, ticks, or connectors on the left at the seam. */
  const PHOTO_SEAM_Y = mid;
  const closenessBlockH = closenessLineHeight + secondsGap;
  const closenessTop = PHOTO_SEAM_Y - closenessBlockH / 2;

  const homeTaglineMetrics = useMemo(() => {
    const closenessCapY =
      closenessTop -
      SHARE_CARD_CAPTION_WAVE_TO_CLOSENESS_GAP -
      CAPTION_BLOCK_H / 2;

    const fontSize = shareCardHomeTaglineFontSize(iconVisible.visibleWidth);
    const lineHeight = Math.max(
      GRID * 4,
      Math.round((fontSize * 1.28) / GRID) * GRID,
    );
    const blockHeight = lineHeight * 2;

    return { fontSize, lineHeight, blockHeight };
  }, [iconVisible.visibleWidth]);

  const homeTaglineFontSize = homeTaglineMetrics.fontSize;
  const homeTaglineLineHeight = homeTaglineMetrics.lineHeight;
  const homeTaglineBlockHeight = homeTaglineMetrics.blockHeight;
  const closenessBottom = PHOTO_SEAM_Y + closenessBlockH / 2;
  const seamGapBottom = GRID * 3;

  const topPhotoCenterY = topBox / 2;
  const bottomPhotoCenterY = mid + bottomBox / 2;
  const taglineTop = visibleIconBottomY + SHARE_CARD_LOGO_TO_TAGLINE_GAP;
  const taglineBottom = taglineTop + homeTaglineBlockHeight;
  const mineAnchorFromHeader =
    taglineBottom + SHARE_CARD_TAGLINE_TO_CAPTION_GAP + CAPTION_BLOCK_H / 2;
  const mineAnchorFromCloseness =
    closenessTop - SHARE_CARD_CAPTION_WAVE_TO_CLOSENESS_GAP - CAPTION_BLOCK_H / 2;

  /** Shift down from the minimum header anchor; clamp so wave stays ≥24px above closeness. */
  const mineAnchorY = Math.min(
    mineAnchorFromCloseness,
    mineAnchorFromHeader + SHARE_CARD_MINE_CAPTION_SHIFT,
  );
  const theirsAnchorY = Math.max(
    bottomPhotoCenterY,
    closenessBottom + seamGapBottom + CAPTION_BLOCK_H / 2,
  );
  return (
    <View ref={ref} style={styles.card} collapsable={false}>
      <View style={styles.textPanel}>
        <View style={styles.logoRow}>
          <View
            style={[
              styles.logoScaleOuter,
              { marginTop: -Math.round(iconVisible.visibleTopTrim) },
            ]}
          >
            <View style={styles.logoScaleInner}>
              <BrandMark size={SHARE_CARD_BRAND_MARK_BASE_SIZE} style={styles.logo} />
            </View>
          </View>
        </View>

        <Text
          style={[
            styles.homeTagline,
            {
              top: taglineTop,
              width: Math.round(iconVisible.visibleWidth),
              left: (TEXT_W - Math.round(iconVisible.visibleWidth)) / 2,
              fontSize: homeTaglineFontSize,
              lineHeight: homeTaglineLineHeight,
            },
          ]}
        >
          {DISCOVER_SHARE_HOME_TAGLINE}
        </Text>

        <CaptionPhotoStack side={copy.mine} anchorY={mineAnchorY} />

        <Text
          style={[
            styles.closeness,
            {
              top: closenessTop,
              fontSize: closenessFontSize,
              lineHeight: closenessLineHeight,
            },
          ]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={TYPE_HERO_MIN / TYPE_HERO}
        >
          {copy.closeness}
        </Text>
        {copy.secondsBetweenLine ? (
          <Text
            style={[
              styles.closenessSeconds,
              {
                top: closenessTop + closenessLineHeight,
                fontSize: secondsFontSize,
                lineHeight: secondsLineHeight,
              },
            ]}
            numberOfLines={1}
          >
            {copy.secondsBetweenLine}
          </Text>
        ) : null}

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

function shareCardWaveMotifPath(width: number): string {
  const curve = logoWaveCurve(width, SHARE_CARD_WAVE_MOTIF_BAND);
  const parts = [`M ${curve.start.x} ${curve.start.y}`];
  for (const c of curve.curves) {
    parts.push(`C ${c.c1.x} ${c.c1.y} ${c.c2.x} ${c.c2.y} ${c.end.x} ${c.end.y}`);
  }
  return parts.join(" ");
}

/** Same motif that previously ran across the Sky panel — one copy per caption stack. */
function ShareCardWaveMotifUnderline() {
  const d = useMemo(() => shareCardWaveMotifPath(TEXT_BLOCK_WIDTH), []);
  return (
    <Svg
      width={TEXT_BLOCK_WIDTH}
      height={SHARE_CARD_WAVE_MOTIF_BAND}
      pointerEvents="none"
      style={styles.captionWaveMotif}
    >
      <Path
        d={d}
        fill="none"
        stroke={SKY_MOTIF}
        strokeWidth={SHARE_CARD_WAVE_MOTIF_STROKE}
        strokeLinecap="round"
      />
    </Svg>
  );
}

/**
 * One photo's left caption: location, topic, feeling (top → bottom), wave base underline.
 */
function CaptionPhotoStack({ side, anchorY }: { side: DiscoverShareSideCopy; anchorY: number }) {
  const top = anchorY - CAPTION_BLOCK_H / 2;
  const hasStack = Boolean(side.place || side.topic || side.feeling);

  return (
    <View style={[styles.caption, { top }]} pointerEvents="none">
      {hasStack ? (
        <View style={styles.captionStack}>
          {side.place ? <Text style={styles.location}>{side.place}</Text> : null}
          {side.topic ? <Text style={styles.topic}>{side.topic}</Text> : null}
          {side.feeling ? (
            <Text style={styles.feeling}>{`feeling ${side.feeling}`}</Text>
          ) : null}
          {side.feeling ? <ShareCardWaveMotifUnderline /> : null}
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
    paddingRight: RIGHT_INSET,
    overflow: "hidden",
  },
  logoRow: {
    width: TEXT_W,
    alignItems: "center",
    paddingTop: SHARE_CARD_HEADER_TOP_GAP,
    marginBottom: GRID * 2,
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
  homeTagline: {
    position: "absolute",
    fontFamily: font.regular,
    color: INK,
    textAlign: "center",
  },
  caption: {
    position: "absolute",
    left: TEXT_BLOCK_LEFT,
    width: TEXT_BLOCK_WIDTH,
  },
  captionStack: {
    alignSelf: "flex-start",
    maxWidth: "100%",
  },
  captionWaveMotif: {
    marginTop: GRID,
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
    left: TEXT_BLOCK_LEFT,
    width: TEXT_BLOCK_WIDTH,
    fontFamily: font.bold,
    fontSize: TYPE_HERO,
    lineHeight: TYPE_HERO_LH,
    color: BRAND_BLUE,
    zIndex: 2,
  },
  closenessSeconds: {
    position: "absolute",
    left: TEXT_BLOCK_LEFT,
    width: TEXT_BLOCK_WIDTH,
    fontFamily: font.medium,
    color: BRAND_BLUE,
    opacity: 0.9,
    zIndex: 2,
  },
  strapline: {
    position: "absolute",
    left: TEXT_BLOCK_LEFT,
    width: TEXT_BLOCK_WIDTH,
    bottom: GRID * 5,
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "flex-start",
    alignItems: "center",
    columnGap: GRID * 2,
    rowGap: GRID * 2,
    overflow: "visible",
  },
  straplinePhrase: {
    flexDirection: "row",
    alignItems: "center",
    gap: GRID + GRID / 2,
    flexShrink: 0,
    overflow: "visible",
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