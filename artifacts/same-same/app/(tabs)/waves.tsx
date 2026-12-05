import { Image, type ImageSource } from "expo-image";
import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
// Image.prefetch used for Make a wave tops so they keep pace with bottoms.
import {
  ActivityIndicator,
  Modal,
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

import { Button } from "@/components/Button";
import { DiscoverShareCard } from "@/components/DiscoverShareCard";
import { Frost } from "@/components/Frost";
import { Icon } from "@/components/Icon";
import { Photo } from "@/components/Photo";
import { Screen } from "@/components/Screen";
import { Txt } from "@/components/Txt";
import { WaveMark } from "@/components/WaveMark";
import { buildWaveShareCopy, isShareableWaveId } from "@/core/waveShare";
import { shareDiscoverCard } from "@/device/discoverShare";
import {
  inboxOfferMyThumbSource,
  inboxOfferTheirThumbSource,
  isPreviewOfferId,
  stripUiShotOfferPad,
  withOptionalSampleOffers,
} from "@/core/sampleOffers";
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
import { findWaveByPhotos, sortOffers, sortWaves } from "@/core/waves";
import { useAppState } from "@/state/AppState";
import { useTabBarClearance } from "@/state/TabBarHeight";
import { colors, font, layout, radius, space } from "@/theme";

/** Chris (29 Nov): short section help on the Waves tab. */
export const MAKE_A_WAVE_HELP_TITLE = "Make a wave";
export const MAKE_A_WAVE_HELP_BODY =
  "When someone sends you a ripple, it appears here. If you agree the moments match, you make a wave.";
export const WAVES_CAUGHT_HELP_TITLE = "Waves caught";
export const WAVES_CAUGHT_HELP_BODY =
  "These are waves you’ve already made — times you and someone else both agreed your moments matched.";
export const WAVES_SECTION_HELP_CLOSE = "Close";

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
 * Same glyph as Match "Offer a Wave" (`WaveMark` / samewave-glyph.png).
 * Width chosen so glyph height ≈ heading cap (~18).
 */
const HEADING_WAVE_MARK_W = 36;

const PairTileSizeContext = React.createContext(TILE_MIN);

/**
 * Waves tab: half Make a wave / half Waves caught. Each section is a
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

/**
 * Web does not honour `adjustsFontSizeToFit`, so size the heading from the
 * measured row width. Bold Inter advance ≈ 0.56em for mixed case.
 */
function fitHeadingSize(fullText: string, width: number, maxSize = 20, minSize = 12): number {
  if (width <= 0 || fullText.length === 0) return maxSize;
  const size = width / (fullText.length * 0.56);
  return Math.max(minSize, Math.min(maxSize, Math.floor(size * 10) / 10));
}

/** You on top: phone owner's photo first on every Waves pair tile. */
function orderPair(mine: Thumb, theirs: Thumb): [Thumb, Thumb] {
  return [mine, theirs];
}

export default function WavesScreen() {
  const router = useRouter();
  const {
    offers,
    offersKnown,
    waves,
    wavesKnown,
    sync,
    syncNow,
    newWaves,
    considerPushPrompt,
    markWaveSeen,
  } = useAppState();
  const tabClearance = useTabBarClearance(space.md);
  const [useSampleData, setUseSampleData] = useState(
    () => testPhotosBuildEnabled() && peekSamplePhotosToggle() !== false,
  );
  const [sectionHelp, setSectionHelp] = useState<"make" | "caught" | null>(null);
  const [shareWave, setShareWave] = useState<Wave | null>(null);
  const [shareBusy, setShareBusy] = useState(false);
  const shareCardRef = useRef<View>(null);

  useEffect(() => {
    if (!testPhotosBuildEnabled()) {
      setUseSampleData(false);
      return;
    }
    void readSamplePhotosToggle().then(setUseSampleData);
    return subscribeSamplePhotosToggle(setUseSampleData);
  }, []);

  // Sync once on focus only — do not re-run when `waves` changes or an
  // optimistic catch-now insert races a second /echoes/mine merge.
  useFocusEffect(
    useCallback(() => {
      traceWaveList("wavesTab.focus", {
        localIds: waves.map((w) => w.id),
        focus: true,
        detail: `wavesKnown=${wavesKnown} sync=${sync} caughtBeforeSync=${waves.length}`,
      });
      void syncNow({ force: true });
      // Intentionally omit waves / sync from deps — identity churn re-fired sync.
      // eslint-disable-next-line react-hooks/exhaustive-deps -- focus-only sync
    }, [syncNow]),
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

  // Tab dot clears once Waves caught tiles are on screen (seenWaveIds persists).
  useFocusEffect(
    useCallback(() => {
      if (newWaves.length === 0) return;
      const ids = newWaves.map((w) => w.id);
      const timer = setTimeout(() => {
        for (const id of ids) markWaveSeen(id);
      }, 350);
      return () => clearTimeout(timer);
    }, [newWaves, markWaveSeen]),
  );

  const pendingOffers = useMemo(() => {
    // Newest-first after sample merge + filter (leftmost = most recently created).
    // Preview fixtures stay listed even when a persisted Wave reused the same
    // sample photo ids (refill recycles images; findWaveByPhotos would empty
    // Make a wave after earlier accepts).
    return sortOffers(
      withOptionalSampleOffers(offers, { useSampleData }).filter((offer) => {
        if (isPreviewOfferId(offer.id)) return true;
        return !findWaveByPhotos(waves, offer.myPhotoId, offer.theirPhotoId);
      }),
    );
  }, [offers, waves, useSampleData]);

  /** Make a wave = pending inbox Ripples. Waves caught = mutual Waves only. */
  const ripplesReceived = useMemo(() => {
    return padOffersForUiShot(pendingOffers);
  }, [pendingOffers]);

  // Strip order = when each Wave was caught/formed (mutualAt → formedAt), newest left.
  // Re-sort here so a remember-"now" stamp cannot leave AppState order wrong.
  const mutualWaves = useMemo(() => {
    return sortWaves(
      withOptionalSampleWaves(waves, { useSamplePhotos: useSampleData }),
    );
  }, [waves, useSampleData]);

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
      const myUri = inboxListTopUri(offer);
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
  }, [ripplesReceived]);

  const openWave = (wave: Wave) => {
    router.push({ pathname: "/wave/[id]", params: { id: wave.id, from: "waves" } });
  };

  const openOffer = (offer: Offer) => {
    // Preview sample Ripples must open Match (Offer a Wave / Pass) — never the
    // Wave splash. Persisted Waves reuse fixture photo ids, so findWaveByPhotos
    // would wrongly skip straight to kinship celebration on Make a wave taps.
    if (!isPreviewOfferId(offer.id)) {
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

  const shareCopy = useMemo(
    () => (shareWave ? buildWaveShareCopy(shareWave) : null),
    [shareWave],
  );

  const onShareCaught = useCallback(
    (item: WaveCaughtItem) => {
      if (shareBusy || item.kind !== "mutual" || !item.waveId) return;
      if (!isShareableWaveId(item.waveId)) return;
      const wave = mutualWaves.find((w) => w.id === item.waveId) ?? null;
      if (!wave) return;
      setShareWave(wave);
    },
    [mutualWaves, shareBusy],
  );

  // Mount Sky card off-screen, then capture + open the OS share sheet.
  useEffect(() => {
    if (!shareWave || !shareCopy) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      void (async () => {
        if (cancelled) return;
        setShareBusy(true);
        try {
          await shareDiscoverCard({
            cardRef: shareCardRef,
            copy: shareCopy,
            mineUri: shareWave.mine.uri,
            theirsUri: shareWave.theirs.uri,
          });
        } finally {
          if (!cancelled) {
            setShareBusy(false);
            setShareWave(null);
          }
        }
      })();
    }, 280);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [shareWave, shareCopy]);

  const makeWaveCount = ripplesReceived.length;
  const wavesCaughtCount = caughtItems.length;
  const rippleWord = makeWaveCount === 1 ? "ripple" : "ripples";
  const makeWaveTitle = `Make a wave (${makeWaveCount} ${rippleWord} received)`;
  const wavesCaughtTitle = `Waves caught (${wavesCaughtCount})`;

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
          titleMain="Make a wave"
          titleMeta={`(${makeWaveCount} ${rippleWord} received)`}
          tone={{ mainColor: colors.textPrimary, metaColor: colors.rippleHeading }}
          showMark={false}
          onHelp={() => setSectionHelp("make")}
          helpAccessibilityLabel="About Make a wave"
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
              Nothing to make a wave yet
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
              const myUri = inboxListTopUri(offer);
              const theirUri =
                offer.theirUri ??
                (theirSource && typeof theirSource === "object" && "uri" in theirSource
                  ? (theirSource.uri as string)
                  : null);
              // Bundled sample thumbs only when there is no network uri (preview fixtures).
              const myBundled =
                !myUri && mySource && !(typeof mySource === "object" && mySource && "uri" in mySource)
                  ? mySource
                  : null;
              const theirBundled =
                !theirUri &&
                theirSource &&
                !(typeof theirSource === "object" && theirSource && "uri" in theirSource)
                  ? theirSource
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
              const [top, bottom] = orderPair(mine, theirs);
              if (myUri) void Image.prefetch(myUri);
              if (theirUri) void Image.prefetch(theirUri);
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
          titleMain="Waves caught"
          titleMeta={`(${wavesCaughtCount})`}
          tone={{ mainColor: colors.textPrimary, metaColor: colors.waveHeading }}
          showMark
          onHelp={() => setSectionHelp("caught")}
          helpAccessibilityLabel="About Waves caught"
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
                bundled: !item.myUri ? mySource : null,
                at: item.at,
              };
              const theirs: Thumb = {
                uri: item.theirUri,
                photoId: item.theirPhotoId,
                bundled: !item.theirUri ? theirSource : null,
                at: item.at,
              };
              const [top, bottom] = orderPair(mine, theirs);
              return (
                <PairStackTile
                  key={item.id}
                  top={top}
                  bottom={bottom}
                  onOpen={() => openCaught(item)}
                  onShare={
                    item.kind === "mutual" && isShareableWaveId(item.waveId)
                      ? () => onShareCaught(item)
                      : undefined
                  }
                  kindLabel={waveCaughtLabel(item.kind)}
                />
              );
            })}
          </PairRow>
        )}
      </View>

      {shareCopy && shareWave ? (
        <View style={styles.shareCapture} pointerEvents="none">
          <DiscoverShareCard
            ref={shareCardRef}
            copy={shareCopy}
            mineUri={shareWave.mine.uri}
            theirsUri={shareWave.theirs.uri}
          />
        </View>
      ) : null}

      <Modal
        visible={sectionHelp !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setSectionHelp(null)}
      >
        <View style={styles.helpScrim}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setSectionHelp(null)}
            accessibilityRole="button"
            accessibilityLabel="Dismiss help"
          />
          <View style={styles.helpCardWrap} accessibilityViewIsModal>
            <Frost kind="card" intensity={80} contentStyle={styles.helpPad}>
              <Txt variant="heading" style={styles.helpTitle}>
                {helpTitle}
              </Txt>
              <Txt tone="secondary" style={styles.helpBody}>
                {helpBody}
              </Txt>
              <Button
                kind="soft"
                label={WAVES_SECTION_HELP_CLOSE}
                onPress={() => setSectionHelp(null)}
                style={styles.helpClose}
              />
            </Frost>
          </View>
        </View>
      </Modal>
    </Screen>
  );
}

function SectionHeading({
  titleMain,
  titleMeta,
  tone,
  showMark = false,
  onHelp,
  helpAccessibilityLabel,
}: {
  titleMain: string;
  titleMeta: string;
  tone?: HeadingTone;
  /** WaveMark only beside Waves caught — Make a wave stays text-only. */
  showMark?: boolean;
  onHelp: () => void;
  helpAccessibilityLabel: string;
}) {
  const [titleWidth, setTitleWidth] = useState(0);
  const fullTitle = `${titleMain} ${titleMeta}`.trim();
  const fontSize = fitHeadingSize(fullTitle, titleWidth);
  const titleType = {
    fontFamily: font.bold,
    fontWeight: "700" as const,
    fontSize,
    lineHeight: fontSize + 4,
    letterSpacing: -0.15,
  };

  return (
    <Frost
      kind="card"
      intensity={68}
      style={styles.sectionFrost}
      contentStyle={[styles.sectionPad, styles.sectionTitleFill]}
    >
      <View style={styles.headingRow}>
        {showMark ? (
          <View style={styles.logoMark} accessibilityElementsHidden>
            <WaveMark width={HEADING_WAVE_MARK_W} />
          </View>
        ) : null}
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
        <Pressable
          onPress={onHelp}
          hitSlop={layout.hitSlop}
          accessibilityRole="button"
          accessibilityLabel={helpAccessibilityLabel}
          style={styles.sectionHelpHit}
        >
          <Icon name="help" size={18} color={colors.waterMuted} />
        </Pressable>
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
function PairStackTile({
  top,
  bottom,
  onOpen,
  onShare,
  kindLabel,
  tileKey,
  holdTopUntilLoad = false,
}: {
  top: Thumb;
  bottom: Thumb;
  onOpen: () => void;
  /** Long-press Share for real mutual Waves (Sky Discover card). */
  onShare?: () => void;
  kindLabel?: string;
  tileKey?: string;
  holdTopUntilLoad?: boolean;
}) {
  const size = React.useContext(PairTileSizeContext);
  const id = tileKey ?? `${top.photoId}|${bottom.photoId}`;
  return (
    <Pressable
      onPress={onOpen}
      onLongPress={onShare}
      delayLongPress={380}
      accessibilityRole="button"
      accessibilityLabel={kindLabel ? `${kindLabel} pair` : "Open their moment"}
      accessibilityHint={
        onShare
          ? "Opens the full-screen Wave layout. Long press shares this Wave"
          : "Opens the full-screen Wave layout"
      }
      style={styles.tileHit}
    >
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
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, justifyContent: "flex-start" },
  /** Off-screen Sky share card capture target (1080×1350). */
  shareCapture: {
    position: "absolute",
    left: -4000,
    top: 0,
    width: 1080,
    height: 1350,
    opacity: 0,
  },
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
  /** Cap-height logo beside the title — full colour like the wave button. */
  logoMark: {
    width: HEADING_WAVE_MARK_W,
    alignItems: "center",
    justifyContent: "center",
  },
  sectionTitle: { marginBottom: 0, flexShrink: 1, flexGrow: 1, minWidth: 0 },
  /** Compact ? beside the section title — hitSlop keeps the tap target easy. */
  sectionHelpHit: {
    width: 24,
    height: 24,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  helpScrim: {
    flex: 1,
    backgroundColor: colors.overlayDark,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: space.lg,
  },
  helpCardWrap: {
    width: "100%",
    maxWidth: 360,
  },
  helpPad: {
    paddingHorizontal: space.lg,
    paddingVertical: space.lg,
    gap: space.sm,
    backgroundColor: colors.background,
  },
  helpTitle: { marginBottom: 0 },
  helpBody: { marginBottom: space.sm },
  helpClose: { alignSelf: "stretch", marginTop: space.sm },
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
