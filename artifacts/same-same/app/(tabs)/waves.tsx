import { Image, type ImageSource } from "expo-image";
import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
// Image.prefetch used for Make a wave tops so they keep pace with bottoms.
import {
  ActivityIndicator,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";

import { Frost } from "@/components/Frost";
import { Icon } from "@/components/Icon";
import { Photo } from "@/components/Photo";
import { Screen } from "@/components/Screen";
import {
  SECTION_HELP_CLOSE,
  SectionHelpButton,
  SectionHelpModal,
} from "@/components/SectionHelp";
import { RippleMark } from "@/components/RippleMark";
import { Txt } from "@/components/Txt";
import { WaveMark } from "@/components/WaveMark";
import {
  asBundledImageSource,
  inboxOfferMyThumbSource,
  inboxOfferTheirThumbSource,
  isPreviewOfferId,
  isPreviewSinglePhotoOffer,
  stripUiShotOfferPad,
  withOptionalSampleOffers,
} from "@/core/sampleOffers";
import {
  demoBundledThumbForPhotoId,
  demoInboxBuildEnabled,
  isDemoOfferId,
  mergeDemoInboxOffers,
  mergeDemoInboxWaves,
} from "@/core/demoInbox";
import { stripPreviewOnlyWaves } from "@/core/stripSampleWaves";
import {
  peekSamplePhotosToggle,
  readSamplePhotosToggle,
  subscribeSamplePhotosToggle,
  testPhotosBuildEnabled,
  withOptionalSampleWaves,
} from "@/core/testPhotos";
import type { Offer, Wave } from "@/core/types";
import { uiShotsBuildEnabled } from "@/core/uiShots";
import { inboxListTopUri } from "@/core/inboxTopPhoto";
import {
  buildWavesCaught,
  waveCaughtLabel,
  type WaveCaughtItem,
} from "@/core/waveCaught";
import { traceWaveList } from "@/core/waveLoopTrace";
import { traceWavePhoto } from "@/core/wavePhotoTrace";
import { refreshRippleRemovedNotice } from "@/core/rippleRemovedNotice";
import { BUILD_82_SHIP_MARKER } from "@/core/inboxAcceptFlow";
import { BUILD_81_SHIP_MARKER } from "@/core/wavesTabBadge";
import { wavesCaughtHeadingMeta } from "@/core/wavesCaughtHeading";

void BUILD_81_SHIP_MARKER;
void BUILD_82_SHIP_MARKER;
import {
  dedupeWavesByPhotoPair,
  findWaveByPhotos,
  orientOfferForViewer,
  orientWaveForViewer,
  orderPairForViewer,
  stackOrientedInboxPair,
  sortOffers,
  sortWaves,
} from "@/core/waves";
import { useAppState } from "@/state/AppState";
import { useSession } from "@/state/session";
import { useTabBarClearance } from "@/state/TabBarHeight";
import { colors, font, radius, space } from "@/theme";

/** Chris: short section help on the Waves tab. */
export const MAKE_A_WAVE_HELP_TITLE = "Making Waves";
export const MAKE_A_WAVE_HELP_BODY =
  "When someone sends you a ripple, it appears here. If you agree the moments match, you make a wave.";
export const WAVES_CAUGHT_HELP_TITLE = "Waves";
export const WAVES_CAUGHT_HELP_BODY =
  "These are waves you’ve already made — times you and someone else both agreed your moments matched.";
/** @deprecated Prefer SECTION_HELP_CLOSE — kept for existing Waves tests. */
export const WAVES_SECTION_HELP_CLOSE = SECTION_HELP_CLOSE;

/** Floor for stacked square thumbs; PairRow onLayout grows them into empty row space. */
const TILE_MIN = 76;
/**
 * Tablet-only ceiling — phones (≤430 logical width) stay uncapped. Gated by
 * window width ≥768 so a fixed max never trims large phones (thumb ~178).
 */
const TILE_MAX_TABLET = 160;
const TABLET_MIN_WIDTH = 768;
const TILE_GAP = 0;
/** Small inset so the stack does not kiss the row edges. */
const ROW_INSET = space.xs;
const UI_SHOT_MAKE_WAVE_PAD = 20;
/** Soft pale-blue edge fade when more tiles sit off-screen to the right. */
const SCROLL_HINT_FADE_OPACITY = 0.28;
const SCROLL_HINT_CHEVRON_OPACITY = 0.35;
/**
 * Shared mark column so Making Waves / Waves titles share a left edge.
 * Wave glyph width chosen so height ≈ heading cap (~18). Ripple mark matches
 * Compose "Send a ripple" size and sits centred in the same column.
 */
const HEADING_WAVE_MARK_W = 36;
const HEADING_RIPPLE_MARK_SIZE = 28;

const PairTileSizeContext = React.createContext(TILE_MIN);

/**
 * Waves tab: half Making Waves / half Waves. Each section is a
 * horizontal strip of stacked photo-pair tiles (no captions). Tap opens
 * Match (pending) or WaveJoin (mutual).
 */
function padOffersForUiShot(items: Offer[]): Offer[] {
  if (!uiShotsBuildEnabled() || items.length === 0 || items.length >= UI_SHOT_MAKE_WAVE_PAD) {
    return items;
  }
  const out: Offer[] = [];
  for (let i = 0; i < UI_SHOT_MAKE_WAVE_PAD; i += 1) {
    const src = items[i % items.length]!;
    out.push({ ...src, id: `${src.id}__pad${i}` });
  }
  return out;
}

type Thumb = {
  uri: string | null | undefined;
  photoId: string;
  bundled: ImageSource | null;
  at: string | null;
};

type HeadingTone = {
  mainColor?: string;
  metaColor?: string;
};

/** Shared heading colours so Making Waves / Waves match. */
const SECTION_HEADING_TONE: HeadingTone = {
  mainColor: colors.textPrimary,
  metaColor: colors.waveHeading,
};

/**
 * Web does not honour `adjustsFontSizeToFit`, so size the heading from the
 * measured row width. Inter Bold mixed-case advance ≈ 0.52em (measured from
 * Inter_700Bold). Both sections share one size from the longer live title.
 * Cap 23 (~2–3pt above the old 20). Always keep the full meta — including
 * "received" — on one line without crowding the ? (letterSpacing + 2px slack).
 * Before layout, use minSize so we never flash a 23pt clip of "received".
 */
const SECTION_HEADING_FIT_SAMPLE = "Making Waves (99 ripples received)";
const WAVES_CAUGHT_FIT_SAMPLE = "Waves (99 new)";
const SECTION_HEADING_MAX_SIZE = 23;
const SECTION_HEADING_MIN_SIZE = 12;
/** Inter_700Bold average advance for mixed case. */
const SECTION_HEADING_CHAR_ADVANCE = 0.52;
/** Matches titleType letterSpacing — folded into the fit so "received" stays. */
const SECTION_HEADING_LETTER_SPACING = -0.15;
const SECTION_HEADING_FIT_SLACK_PX = 2;

function fitHeadingSize(
  fullText: string,
  width: number,
  maxSize = SECTION_HEADING_MAX_SIZE,
  minSize = SECTION_HEADING_MIN_SIZE,
  sharedSample?: string,
): number {
  if (width <= 0 || fullText.length === 0) return minSize;
  const floor =
    sharedSample && sharedSample.length > 0
      ? sharedSample
      : SECTION_HEADING_FIT_SAMPLE;
  const sample = fullText.length >= floor.length ? fullText : floor;
  const n = Math.max(1, sample.length);
  const size =
    (width -
      SECTION_HEADING_FIT_SLACK_PX -
      SECTION_HEADING_LETTER_SPACING * (n - 1)) /
    (n * SECTION_HEADING_CHAR_ADVANCE);
  return Math.max(minSize, Math.min(maxSize, Math.floor(size * 10) / 10));
}

/** Bundled require() thumbs — demo / preview fixtures never fetch demo_photo_* from API. */
function bundledInboxThumb(
  offerSource: ImageSource | null | undefined,
  photoId: string,
): ImageSource | null {
  return (
    asBundledImageSource(offerSource ?? null) ??
    demoBundledThumbForPhotoId(photoId)
  );
}

export default function WavesScreen() {
  const router = useRouter();
  const {
    offers,
    offersKnown,
    waves,
    wavesKnown,
    ripples,
    sync,
    syncNow,
    purgePreviewOnlyWaves,
    newWaves,
    considerPushPrompt,
    ownedPhotoIds,
  } = useAppState();
  const { getToken } = useSession();
  const ownPhotoIds = ownedPhotoIds;
  const tabClearance = useTabBarClearance(space.md);
  const [useSampleData, setUseSampleData] = useState(
    () => testPhotosBuildEnabled() && peekSamplePhotosToggle() !== false,
  );
  const [sectionHelp, setSectionHelp] = useState<"make" | "caught" | null>(null);

  useEffect(() => {
    if (!testPhotosBuildEnabled()) {
      setUseSampleData(false);
      return;
    }
    void readSamplePhotosToggle().then(setUseSampleData);
    return subscribeSamplePhotosToggle(setUseSampleData);
  }, []);

  // Purge sticky sample Waves immediately, then sync. Do not re-run when
  // `waves` changes or an optimistic catch-now insert races a second merge.
  useFocusEffect(
    useCallback(() => {
      purgePreviewOnlyWaves();
      traceWaveList("wavesTab.focus", {
        localIds: waves.map((w) => w.id),
        focus: true,
        detail: `wavesKnown=${wavesKnown} sync=${sync} caughtBeforeSync=${waves.length}`,
      });
      void syncNow({ force: true });
      void refreshRippleRemovedNotice(getToken);
      // Intentionally omit waves / sync from deps — identity churn re-fired sync.
      // eslint-disable-next-line react-hooks/exhaustive-deps -- focus-only sync
    }, [syncNow, purgePreviewOnlyWaves, getToken]),
  );

  // Denied-permission settings nudge when inbox / new Wave needs attention.
  useFocusEffect(
    useCallback(() => {
      const hasPending = offers.some((offer) => {
        if (isPreviewOfferId(offer.id)) return false;
        return !findWaveByPhotos(waves, offer.myPhotoId, offer.theirPhotoId);
      });
      const hasNewWave = newWaves.length > 0;
      if (!hasPending && !hasNewWave) return;
      void considerPushPrompt("waves");
    }, [offers, waves, newWaves, considerPushPrompt]),
  );

  const pendingOffers = useMemo(() => {
    const mergedOffers = demoInboxBuildEnabled()
      ? mergeDemoInboxOffers(offers)
      : withOptionalSampleOffers(offers, { useSampleData });
    // Newest-first after sample merge + filter (leftmost = most recently created).
    // Preview fixtures stay listed even when a persisted Wave reused the same
    // sample photo ids (refill recycles images; findWaveByPhotos would empty
    // Make a wave after earlier accepts).
    return sortOffers(
      mergedOffers
        .map((offer) => orientOfferForViewer(offer, ownPhotoIds))
        .filter((offer) => {
          if (isPreviewOfferId(offer.id) || isDemoOfferId(offer.id)) return true;
          return !findWaveByPhotos(waves, offer.myPhotoId, offer.theirPhotoId);
        }),
    );
  }, [offers, waves, useSampleData, ownPhotoIds]);

  /** Make a wave = pending inbox Ripples. Waves caught = mutual Waves only. */
  const ripplesReceived = useMemo(() => {
    return padOffersForUiShot(pendingOffers);
  }, [pendingOffers]);

  // Strip order = when each Wave was caught/formed (mutualAt → formedAt), newest left.
  // Re-sort here so a remember-"now" stamp cannot leave AppState order wrong.
  // Belt-and-suspenders: also strip preview-only rows here so the count and
  // carousel never show samples while AppState finishes purging.
  const clientFixturesOn = testPhotosBuildEnabled() || demoInboxBuildEnabled();

  const mutualWaves = useMemo(() => {
    const merged = mergeDemoInboxWaves(
      withOptionalSampleWaves(waves, { useSamplePhotos: useSampleData }),
    );
  const ordered = sortWaves(
      stripPreviewOnlyWaves(dedupeWavesByPhotoPair(merged), clientFixturesOn),
    );
    return ordered.map((w) => orientWaveForViewer(w, ownPhotoIds));
  }, [waves, useSampleData, clientFixturesOn, ownPhotoIds]);

  const caughtItems = useMemo(() => {
    return buildWavesCaught({ waves: mutualWaves });
  }, [mutualWaves]);

  const caughtLeftId = caughtItems[0]?.id ?? "";
  /** Bumped when leftmost Wave changes while this tab is blurred — force snap on focus. */
  const [caughtSnapToken, setCaughtSnapToken] = useState(0);
  const leftIdOnBlurRef = useRef(caughtLeftId);

  useFocusEffect(
    useCallback(() => {
      if (
        caughtLeftId &&
        leftIdOnBlurRef.current &&
        leftIdOnBlurRef.current !== caughtLeftId
      ) {
        setCaughtSnapToken((n) => n + 1);
      }
      return () => {
        leftIdOnBlurRef.current = caughtLeftId;
      };
    }, [caughtLeftId]),
  );

  // Preview / Chris verify: log catch timestamps and final left→right order.
  useEffect(() => {
    if (process.env.EXPO_PUBLIC_TEST_PHOTOS !== "1") return;
    if (caughtItems.length === 0) return;
    const rows = caughtItems.map((item, index) => ({
      index,
      id: item.id,
      at: item.at,
    }));
    console.log("[waves-caught-order]", JSON.stringify(rows));
  }, [caughtItems]);

  const loadingRipples = !offersKnown && sync === "syncing";
  const loadingWaves = !wavesKnown && sync === "syncing";

  // Never call traceWavePhoto during render — overlay setState warns (Chris 30 Nov).
  useEffect(() => {
    for (const offer of ripplesReceived) {
      const myUri = inboxListTopUri(offer, ownPhotoIds);
      const mySource = inboxOfferMyThumbSource(offer);
      const myBundled =
        !myUri && mySource && !(typeof mySource === "object" && mySource && "uri" in mySource)
          ? mySource
          : null;
      traceWavePhoto("waves.makeAWave.top", {
        waveId: offer.id,
        minePhotoId: offer.myPhotoId,
        uri: myUri,
        detail: `bundled=${Boolean(myBundled)} capture=${Boolean(myUri && /^(file|content):/i.test(myUri))}`,
        rejected: Boolean(myUri && /^(file|content):/i.test(myUri)),
      });
    }
  }, [ripplesReceived, ownPhotoIds]);

  const openWave = (wave: Wave) => {
    router.push({ pathname: "/wave/[id]", params: { id: wave.id, from: "waves" } });
  };

  const openOffer = (offer: Offer) => {
    // Preview sample Ripples must open Match (Offer a Wave / Pass) — never the
    // Wave splash. Persisted Waves reuse fixture photo ids, so findWaveByPhotos
    // would wrongly skip straight to kinship celebration on Make a wave taps.
    if (!isPreviewOfferId(offer.id) && !isDemoOfferId(offer.id)) {
      const mutual = findWaveByPhotos(waves, offer.myPhotoId, offer.theirPhotoId);
      if (mutual) {
        openWave(mutual);
        return;
      }
    }
    // UI_SHOTS pads list ids (`__padN`); Match must resolve the bare offer id.
    const offerId = stripUiShotOfferPad(offer.id);
    router.push({
      pathname: "/match",
      params: {
        photoId: offer.myPhotoId,
        from: "waves",
        stage: "wave",
        offerId,
      },
    });
  };

  const openCaught = (item: WaveCaughtItem) => {
    if (item.kind === "mutual" && item.waveId) {
      router.push({
        pathname: "/wave/[id]",
        params: { id: item.waveId, from: "waves" },
      });
      return;
    }
    if (item.kind === "they_waved" && item.offerId) {
      openOffer({
        id: item.offerId,
        myPhotoId: item.myPhotoId,
        theirPhotoId: item.theirPhotoId,
        createdAt: item.at,
        myUri: item.myUri,
        theirUri: item.theirUri,
      });
    }
  };

  const makeWaveCount = ripplesReceived.length;
  const unopenedWavesCount = newWaves.length;
  const unopenedWaveIds = useMemo(
    () => new Set(newWaves.map((wave) => wave.id)),
    [newWaves],
  );
  const rippleWord = makeWaveCount === 1 ? "ripple" : "ripples";
  const makeWaveTitle = `Making Waves (${makeWaveCount} ${rippleWord} received)`;
  const wavesCaughtMeta = wavesCaughtHeadingMeta(unopenedWavesCount);
  const wavesCaughtTitle = `Waves ${wavesCaughtMeta}`;
  /** Longer live title wins so both headings share one fitted size. */
  const headingFitSample = [makeWaveTitle, wavesCaughtTitle, WAVES_CAUGHT_FIT_SAMPLE].reduce(
    (longest, candidate) => (candidate.length > longest.length ? candidate : longest),
    makeWaveTitle,
  );

  const helpTitle =
    sectionHelp === "make"
      ? MAKE_A_WAVE_HELP_TITLE
      : sectionHelp === "caught"
        ? WAVES_CAUGHT_HELP_TITLE
        : "";
  const helpBody =
    sectionHelp === "make"
      ? MAKE_A_WAVE_HELP_BODY
      : sectionHelp === "caught"
        ? WAVES_CAUGHT_HELP_BODY
        : "";

  return (
    <Screen
      scene="none"
      mark="wave"
      reserveBottom={tabClearance}
      style={styles.screen}
    >
      <View style={styles.half} accessibilityLabel={makeWaveTitle}>
        <SectionHeading
          titleMain="Making Waves"
          titleMeta={`(${makeWaveCount} ${rippleWord} received)`}
          fitSample={headingFitSample}
          tone={SECTION_HEADING_TONE}
          mark="ripple"
          onHelp={() => setSectionHelp("make")}
          helpAccessibilityLabel="About Making Waves"
        />

        {loadingRipples ? (
          <EmptyCard>
            <ActivityIndicator color={colors.waterMid} />
            <Txt tone="secondary" center style={styles.emptyBody}>
              Checking for moments…
            </Txt>
          </EmptyCard>
        ) : ripplesReceived.length === 0 ? (
          <EmptyCard>
            <Txt tone="primary" center>
              Currently no Ripples received. Ripples may arrive in a few days.
            </Txt>
            <Txt variant="quiet" tone="primary" center style={styles.emptyBody}>
              When someone matches their moment to one of yours, it lands here.
            </Txt>
          </EmptyCard>
        ) : (
          <PairRow
            accessibilityLabel="Make a wave list"
            scrollAnchor={ripplesReceived[0]?.id ?? ""}
          >
            {ripplesReceived.map((offer) => {
              const mySource = inboxOfferMyThumbSource(offer);
              const theirSource = inboxOfferTheirThumbSource(offer);
              // Server/network uri only for the top (yours) — never a local camera file.
              const myUri = inboxListTopUri(offer, ownPhotoIds);
              const theirUri =
                offer.theirUri ??
                (theirSource && typeof theirSource === "object" && "uri" in theirSource
                  ? (theirSource.uri as string)
                  : null);
              // Bundled sample thumbs only when there is no network uri (preview fixtures).
              const myBundled = !myUri ? bundledInboxThumb(mySource, offer.myPhotoId) : null;
              const theirBundled = !theirUri
                ? bundledInboxThumb(theirSource, offer.theirPhotoId)
                : null;
              const mine: Thumb = {
                uri: myUri,
                photoId: offer.myPhotoId,
                bundled: myBundled,
                at: offer.createdAt,
              };
              const theirs: Thumb = {
                uri: theirUri,
                photoId: offer.theirPhotoId,
                bundled: theirBundled,
                at: offer.createdAt,
              };
              const [top, bottom] = stackOrientedInboxPair(mine, theirs);
              if (myUri) void Image.prefetch(myUri);
              if (theirUri) void Image.prefetch(theirUri);
              if (isPreviewSinglePhotoOffer(offer.id)) {
                return (
                  <SinglePhotoTile
                    key={offer.id}
                    tileKey={offer.id}
                    photo={theirs}
                    onOpen={() => openOffer(offer)}
                  />
                );
              }
              return (
                <PairStackTile
                  key={offer.id}
                  tileKey={offer.id}
                  top={top}
                  bottom={bottom}
                  onOpen={() => openOffer(offer)}
                  kindLabel="Make a wave"
                  holdTopUntilLoad
                />
              );
            })}
          </PairRow>
        )}
      </View>

      <View style={styles.half} accessibilityLabel={wavesCaughtTitle}>
        <SectionHeading
          titleMain="Waves"
          titleMeta={wavesCaughtMeta}
          fitSample={headingFitSample}
          tone={SECTION_HEADING_TONE}
          mark="wave"
          onHelp={() => setSectionHelp("caught")}
          helpAccessibilityLabel="About Waves"
        />

        {loadingWaves ? (
          <EmptyCard>
            <ActivityIndicator color={colors.waterMid} />
          </EmptyCard>
        ) : caughtItems.length === 0 ? (
          <EmptyCard>
            <Txt tone="primary" center>
              No Waves caught yet
            </Txt>
            <Txt variant="quiet" tone="primary" center style={styles.emptyBody}>
              When someone waved on your Ripple, your moments stay here.
            </Txt>
          </EmptyCard>
        ) : (
          <PairRow
            accessibilityLabel="Waves caught list"
            scrollAnchor={caughtLeftId}
            forceSnapToken={caughtSnapToken}
          >
            {caughtItems.map((item) => {
              const mySource =
                item.kind === "they_waved"
                  ? inboxOfferMyThumbSource({
                      id: item.offerId ?? item.id,
                      myPhotoId: item.myPhotoId,
                      theirPhotoId: item.theirPhotoId,
                      createdAt: item.at,
                      myUri: item.myUri,
                      theirUri: item.theirUri,
                    })
                  : null;
              const theirSource =
                item.kind === "they_waved"
                  ? inboxOfferTheirThumbSource({
                      id: item.offerId ?? item.id,
                      myPhotoId: item.myPhotoId,
                      theirPhotoId: item.theirPhotoId,
                      createdAt: item.at,
                      myUri: item.myUri,
                      theirUri: item.theirUri,
                    })
                  : null;
              const mine: Thumb = {
                uri: item.myUri,
                photoId: item.myPhotoId,
                bundled: !item.myUri
                  ? bundledInboxThumb(mySource, item.myPhotoId)
                  : null,
                at: item.at,
              };
              const theirs: Thumb = {
                uri: item.theirUri,
                photoId: item.theirPhotoId,
                bundled: !item.theirUri
                  ? bundledInboxThumb(theirSource, item.theirPhotoId)
                  : null,
                at: item.at,
              };
              const [top, bottom] =
                item.kind === "they_waved"
                  ? orderPairForViewer(
                      mine,
                      theirs,
                      ownPhotoIds,
                      item.offerId ?? item.id,
                    )
                  : stackOrientedInboxPair(mine, theirs);
              const showNewBadge =
                item.kind === "mutual" &&
                Boolean(item.waveId && unopenedWaveIds.has(item.waveId));
              return (
                <PairStackTile
                  key={item.id}
                  top={top}
                  bottom={bottom}
                  onOpen={() => openCaught(item)}
                  kindLabel={waveCaughtLabel(item.kind)}
                  showWaveNewBadge={showNewBadge}
                />
              );
            })}
          </PairRow>
        )}
      </View>

      <SectionHelpModal
        visible={sectionHelp !== null}
        title={helpTitle}
        body={helpBody}
        onClose={() => setSectionHelp(null)}
      />
    </Screen>
  );
}

function SectionHeading({
  titleMain,
  titleMeta,
  fitSample,
  tone,
  mark = "wave",
  onHelp,
  helpAccessibilityLabel,
}: {
  titleMain: string;
  titleMeta: string;
  /** Shared longer title so Making Waves / Waves resolve to the same size. */
  fitSample?: string;
  tone?: HeadingTone;
  /** Ripple mark on Making Waves; WaveMark on Waves — same column / left edge. */
  mark?: "ripple" | "wave";
  onHelp: () => void;
  helpAccessibilityLabel: string;
}) {
  const [titleWidth, setTitleWidth] = useState(0);
  const fullTitle = `${titleMain} ${titleMeta}`.trim();
  const fontSize = fitHeadingSize(
    fullTitle,
    titleWidth,
    SECTION_HEADING_MAX_SIZE,
    SECTION_HEADING_MIN_SIZE,
    fitSample,
  );
  const titleType = {
    fontFamily: font.bold,
    fontWeight: "700" as const,
    fontSize,
    lineHeight: fontSize + 4,
    letterSpacing: SECTION_HEADING_LETTER_SPACING,
    textAlign: "left" as const,
  };

  return (
    <Frost
      kind="card"
      intensity={68}
      style={styles.sectionFrost}
      contentStyle={[styles.sectionPad, styles.sectionTitleFill]}
    >
      <View style={styles.headingRow}>
        <View style={styles.logoMark} accessibilityElementsHidden>
          {mark === "ripple" ? (
            <RippleMark
              size={HEADING_RIPPLE_MARK_SIZE}
              animated={false}
              color={colors.waterMuted}
            />
          ) : (
            <WaveMark width={HEADING_WAVE_MARK_W} />
          )}
        </View>
        <View
          style={styles.sectionTitle}
          onLayout={(event) => {
            const next = Math.floor(event.nativeEvent.layout.width);
            setTitleWidth((prev) => (prev === next ? prev : next));
          }}
        >
          <Text
            accessibilityRole="header"
            accessibilityLabel={fullTitle}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={SECTION_HEADING_MIN_SIZE / SECTION_HEADING_MAX_SIZE}
            ellipsizeMode="clip"
            style={titleType}
          >
            <Text style={[titleType, { color: tone?.mainColor ?? colors.textPrimary }]}>
              {titleMain}{" "}
            </Text>
            <Text style={[titleType, { color: tone?.metaColor ?? colors.rippleHeading }]}>
              {titleMeta}
            </Text>
          </Text>
        </View>
        <SectionHelpButton onPress={onHelp} accessibilityLabel={helpAccessibilityLabel} />
      </View>
    </Frost>
  );
}

function EmptyCard({ children }: { children: React.ReactNode }) {
  return (
    <Frost
      kind="card"
      intensity={72}
      style={styles.emptyCard}
      contentStyle={[styles.emptyPad, styles.readableFill]}
    >
      {children}
    </Frost>
  );
}

/**
 * Horizontal strip sized from the flex row: thumbs grow so the stacked
 * pair fills empty vertical space (minus a small inset). Trailing fade +
 * chevron while more tiles remain.
 */
function PairRow({
  children,
  accessibilityLabel,
  scrollAnchor = "",
  forceSnapToken = 0,
}: {
  children: React.ReactNode;
  accessibilityLabel: string;
  /** Newest tile id — snap left only when this id changes (new Wave) or first mount. */
  scrollAnchor?: string;
  /** Extra snap (e.g. Waves tab focused after a Wave was caught while away). */
  forceSnapToken?: number;
}) {
  const [showHint, setShowHint] = useState(false);
  const [tileSize, setTileSize] = useState(TILE_MIN);
  const { width: windowW } = useWindowDimensions();
  const layoutW = useRef(0);
  const contentW = useRef(0);
  const offsetX = useRef(0);
  // RN 0.88 ScrollView ref typings are awkward — keep a narrow scroll host.
  const scrollRef = useRef<{ scrollTo: (opts: { x?: number; y?: number; animated?: boolean }) => void } | null>(null);
  /** Last anchor we snapped for — null until first mount snap. */
  const lastSnappedAnchorRef = useRef<string | null>(null);
  /** Pending snap if ScrollView ref was not ready when the anchor changed. */
  const pendingSnapRef = useRef(false);
  const lastForceSnapRef = useRef(0);

  const refreshHint = useCallback(() => {
    if (layoutW.current <= 0 || contentW.current <= 0) {
      setShowHint(false);
      return;
    }
    const remaining = contentW.current - (offsetX.current + layoutW.current);
    setShowHint(remaining > 8);
  }, []);

  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    offsetX.current = event.nativeEvent.contentOffset.x;
    refreshHint();
  };

  const snapNewestLeft = useCallback(() => {
    offsetX.current = 0;
    if (!scrollRef.current) {
      pendingSnapRef.current = true;
      return;
    }
    pendingSnapRef.current = false;
    scrollRef.current.scrollTo({ x: 0, animated: false });
    refreshHint();
  }, [refreshHint]);

  // Snap only on first mount or when a genuinely new leftmost Wave appears —
  // never on layout / content-size refresh (that flicked Chris back left while scrolling).
  useEffect(() => {
    if (!scrollAnchor) return;
    if (lastSnappedAnchorRef.current === scrollAnchor) return;
    lastSnappedAnchorRef.current = scrollAnchor;
    snapNewestLeft();
  }, [scrollAnchor, snapNewestLeft]);

  // Re-snap when returning to Waves after a new leftmost catch (scrollTo while
  // blurred is unreliable on device).
  useEffect(() => {
    if (!forceSnapToken || forceSnapToken === lastForceSnapRef.current) return;
    lastForceSnapRef.current = forceSnapToken;
    if (scrollAnchor) lastSnappedAnchorRef.current = scrollAnchor;
    snapNewestLeft();
  }, [forceSnapToken, scrollAnchor, snapNewestLeft]);

  return (
    <View
      style={styles.rowWrap}
      onLayout={(event) => {
        const h = event.nativeEvent.layout.height;
        // Two cover squares stacked — grow into the measured row so empty space collapses.
        const fitted = Math.max(TILE_MIN, Math.floor((h - ROW_INSET * 2) / 2));
        // Cap only on tablet-class windows; phones keep the uncapped fitted size.
        const next =
          windowW >= TABLET_MIN_WIDTH ? Math.min(TILE_MAX_TABLET, fitted) : fitted;
        setTileSize((prev) => (prev === next ? prev : next));
      }}
    >
      <PairTileSizeContext.Provider value={tileSize}>
        <ScrollView
          ref={(node) => {
            scrollRef.current = node
              ? { scrollTo: (opts) => node.scrollTo(opts) }
              : null;
            // Only finish a pending new-wave / mount snap — never force on every ref churn.
            if (node && pendingSnapRef.current) snapNewestLeft();
          }}
          horizontal
          // Not inverted / not row-reverse: children[0] is the left edge, so
          // callers must pass newest-first arrays for "most recent on the left".
          style={styles.rowScroll}
          contentContainerStyle={styles.rowContent}
          showsHorizontalScrollIndicator={false}
          nestedScrollEnabled
          onScroll={onScroll}
          scrollEventThrottle={16}
          onLayout={(event) => {
            layoutW.current = event.nativeEvent.layout.width;
            refreshHint();
          }}
          onContentSizeChange={(w) => {
            contentW.current = w;
            refreshHint();
          }}
          accessibilityLabel={accessibilityLabel}
        >
          {children}
        </ScrollView>
      </PairTileSizeContext.Provider>
      {showHint ? (
        <View style={styles.scrollHint} pointerEvents="none" accessibilityElementsHidden>
          <View style={styles.scrollFade} />
          <View style={styles.scrollChevron}>
            <Icon name="chevron" size={16} color={colors.waterSoft} />
          </View>
        </View>
      ) : null}
    </View>
  );
}

function PairThumb({
  uri,
  photoId,
  bundled,
  label,
  size,
  slotKey,
  holdUntilLoad = false,
  priority = "normal",
}: {
  uri: string | null | undefined;
  photoId: string;
  bundled: ImageSource | null;
  label: string;
  size: number;
  /** Remount the whole image when the offer/slot changes — no recycled bitmap. */
  slotKey: string;
  holdUntilLoad?: boolean;
  priority?: "low" | "normal" | "high";
}) {
  const thumbStyle = [styles.momentThumb, { width: size, height: size }];
  if (bundled) {
    return (
      <Image
        key={slotKey}
        source={bundled}
        style={thumbStyle}
        contentFit="cover"
        accessibilityLabel={label}
      />
    );
  }
  return (
    <Photo
      key={slotKey}
      uri={uri ?? null}
      ownPhotoId={uri ? undefined : photoId}
      recyclingKey={slotKey}
      holdUntilLoad={holdUntilLoad}
      priority={priority}
      quiet
      style={thumbStyle}
      accessibilityLabel={label}
    />
  );
}

/** Stacked photo pair box — size follows PairRow measurement. */
const WAVE_NEW_BADGE_W = 22;

function PairStackTile({
  top,
  bottom,
  onOpen,
  kindLabel,
  tileKey,
  holdTopUntilLoad = false,
  showWaveNewBadge = false,
}: {
  top: Thumb;
  bottom: Thumb;
  onOpen: () => void;
  kindLabel?: string;
  tileKey?: string;
  holdTopUntilLoad?: boolean;
  showWaveNewBadge?: boolean;
}) {
  const size = React.useContext(PairTileSizeContext);
  const id = tileKey ?? `${top.photoId}|${bottom.photoId}`;
  return (
    <Pressable
      onPress={onOpen}
      accessibilityRole="button"
      accessibilityLabel={kindLabel ? `${kindLabel} pair` : "Open their moment"}
      accessibilityHint="Opens the full-screen Wave layout"
      style={styles.tileHit}
    >
      <View style={[styles.tileOuter, { width: size }]}>
        {showWaveNewBadge ? (
          <View style={styles.waveNewBadge} accessibilityElementsHidden>
            <WaveMark width={WAVE_NEW_BADGE_W} />
          </View>
        ) : null}
        <View style={[styles.tile, { width: size }]} accessibilityLabel="Matched photo pair">
        <PairThumb
          uri={top.uri}
          photoId={top.photoId}
          bundled={top.bundled}
          label="Your photo"
          size={size}
          slotKey={`${id}:top:${top.photoId}`}
          holdUntilLoad={holdTopUntilLoad}
          priority="high"
        />
        <PairThumb
          uri={bottom.uri}
          photoId={bottom.photoId}
          bundled={bottom.bundled}
          label="Their photo"
          size={size}
          slotKey={`${id}:bottom:${bottom.photoId}`}
          priority="high"
        />
        </View>
      </View>
    </Pressable>
  );
}

/** Preview-only Ripple: one photo in Making Waves. Opens the same full pair. */
function SinglePhotoTile({
  photo,
  onOpen,
  tileKey,
}: {
  photo: Thumb;
  onOpen: () => void;
  tileKey: string;
}) {
  const size = React.useContext(PairTileSizeContext);
  return (
    <Pressable
      onPress={onOpen}
      accessibilityRole="button"
      accessibilityLabel="Make a wave, single photo"
      accessibilityHint="Opens the full-screen Ripple"
      style={styles.tileHit}
    >
      <View style={[styles.tile, { width: size }]}>
        <PairThumb
          uri={photo.uri}
          photoId={photo.photoId}
          bundled={photo.bundled}
          label="Their photo"
          size={size}
          slotKey={`${tileKey}:single:${photo.photoId}`}
          priority="high"
        />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, justifyContent: "flex-start" },
  half: {
    flex: 1,
    minHeight: 0,
    marginBottom: space.xs,
  },
  /** Full-width title box across the content column (Chris request). */
  sectionFrost: {
    marginBottom: space.xs,
    alignSelf: "stretch",
    marginHorizontal: ROW_INSET,
    flexShrink: 0,
  },
  sectionPad: {
    paddingHorizontal: 6,
    paddingVertical: space.xs,
  },
  headingRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-start",
    gap: space.sm,
  },
  /** Cap-height logo beside the title — fixed column so both headings share a left edge. */
  logoMark: {
    width: HEADING_WAVE_MARK_W,
    minWidth: HEADING_WAVE_MARK_W,
    flexShrink: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  sectionTitle: {
    marginBottom: 0,
    flexShrink: 1,
    flexGrow: 1,
    minWidth: 0,
    alignItems: "flex-start",
  },
  rowWrap: { flex: 1, alignSelf: "stretch", minHeight: 0 },
  rowScroll: { flex: 1, alignSelf: "stretch" },
  rowContent: {
    paddingHorizontal: space.xs,
    paddingVertical: ROW_INSET,
    alignItems: "center",
    gap: space.sm,
  },
  scrollHint: {
    position: "absolute",
    right: 0,
    top: 0,
    bottom: 0,
    width: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  scrollFade: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.softAccent,
    opacity: SCROLL_HINT_FADE_OPACITY,
  },
  scrollChevron: {
    opacity: SCROLL_HINT_CHEVRON_OPACITY,
  },
  emptyCard: { marginHorizontal: space.sm },
  /** Pale moss under section pills / empty cards (linen stays on the canvas). */
  readableFill: {
    backgroundColor: colors.surface,
  },
  /** Chris: "nice green" for both Waves section title boxes. */
  sectionTitleFill: {
    backgroundColor: colors.niceGreen,
  },
  emptyPad: {
    paddingHorizontal: space.lg,
    paddingVertical: space.lg,
    gap: space.sm,
    alignItems: "center",
  },
  emptyBody: { maxWidth: 300 },
  /** Shadow on the hit target so overflow:hidden on the tile doesn't clip it. */
  tileHit: {
    flexShrink: 0,
    borderRadius: radius.md,
    ...Platform.select({
      ios: {
        shadowColor: colors.ink,
        shadowOpacity: 0.1,
        shadowRadius: 5,
        shadowOffset: { width: 0, height: 2 },
      },
      android: { elevation: 2 },
      default: {
        shadowColor: colors.ink,
        shadowOpacity: 0.1,
        shadowRadius: 5,
        shadowOffset: { width: 0, height: 2 },
      },
    }),
  },
  /** Separate wave/ripple box: rounded border; thumbs fill cover. Width set inline. */
  tileOuter: {
    position: "relative",
    flexShrink: 0,
  },
  waveNewBadge: {
    position: "absolute",
    top: 4,
    right: 4,
    zIndex: 2,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    padding: 2,
    ...Platform.select({
      ios: {
        shadowColor: colors.ink,
        shadowOpacity: 0.12,
        shadowRadius: 3,
        shadowOffset: { width: 0, height: 1 },
      },
      android: { elevation: 2 },
      default: {},
    }),
  },
  tile: {
    borderRadius: radius.md,
    overflow: "hidden",
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.waterSoft,
    gap: TILE_GAP,
  },
  momentThumb: {
    backgroundColor: colors.surface,
  },
});
