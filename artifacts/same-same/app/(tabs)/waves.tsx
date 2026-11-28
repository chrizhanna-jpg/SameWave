import { Image, type ImageSource } from "expo-image";
import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";

import { Frost } from "@/components/Frost";
import { Icon } from "@/components/Icon";
import { Photo } from "@/components/Photo";
import { RippleMark } from "@/components/RippleMark";
import { Screen } from "@/components/Screen";
import { Txt } from "@/components/Txt";
import { WaveMark } from "@/components/WaveMark";
import {
  inboxOfferMyThumbSource,
  inboxOfferTheirThumbSource,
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
import { findWaveByPhotos } from "@/core/waves";
import { useAppState } from "@/state/AppState";
import { useTabBarClearance } from "@/state/TabBarHeight";
import { colors, radius, space } from "@/theme";

/** Icon-style stacked pair: two square thumbs, one above the other. */
const TILE_W = 76;
const TILE_GAP = 0;
const UI_SHOT_MAKE_WAVE_PAD = 20;
/** Soft pale-blue edge fade when more tiles sit off-screen to the right. */
const SCROLL_HINT_FADE_OPACITY = 0.28;
const SCROLL_HINT_CHEVRON_OPACITY = 0.35;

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

/** Earlier photo on top; if times missing, the person's own photo first. */
function orderPair(mine: Thumb, theirs: Thumb): [Thumb, Thumb] {
  const a = mine.at ? Date.parse(mine.at) : NaN;
  const b = theirs.at ? Date.parse(theirs.at) : NaN;
  if (Number.isFinite(a) && Number.isFinite(b) && a !== b) {
    return a < b ? [mine, theirs] : [theirs, mine];
  }
  return [mine, theirs];
}

export default function WavesScreen() {
  const router = useRouter();
  const { offers, offersKnown, waves, wavesKnown, sync, syncNow } = useAppState();
  const tabClearance = useTabBarClearance(space.md);
  const [useSampleData, setUseSampleData] = useState(
    () => testPhotosBuildEnabled() && peekSamplePhotosToggle() !== false,
  );

  useEffect(() => {
    if (!testPhotosBuildEnabled()) {
      setUseSampleData(false);
      return;
    }
    void readSamplePhotosToggle().then(setUseSampleData);
    return subscribeSamplePhotosToggle(setUseSampleData);
  }, []);

  useFocusEffect(
    useCallback(() => {
      void syncNow({ force: true });
    }, [syncNow]),
  );

  const ripplesReceived = useMemo(() => {
    const pending = withOptionalSampleOffers(offers, { useSampleData }).filter(
      (offer) => !findWaveByPhotos(waves, offer.myPhotoId, offer.theirPhotoId),
    );
    return padOffersForUiShot(pending);
  }, [offers, waves, useSampleData]);

  const mutualWaves = useMemo(() => {
    return withOptionalSampleWaves(waves, { useSamplePhotos: useSampleData });
  }, [waves, useSampleData]);

  const loadingRipples = !offersKnown && sync === "syncing";
  const loadingWaves = !wavesKnown && sync === "syncing";

  const openWave = (wave: Wave) => {
    router.push({ pathname: "/wave/[id]", params: { id: wave.id } });
  };

  const openOffer = (offer: Offer) => {
    const mutual = findWaveByPhotos(waves, offer.myPhotoId, offer.theirPhotoId);
    if (mutual) {
      openWave(mutual);
      return;
    }
    router.push({
      pathname: "/match",
      params: {
        photoId: offer.myPhotoId,
        from: "waves",
        stage: "wave",
        offerId: offer.id,
      },
    });
  };

  const makeWaveCount = ripplesReceived.length;
  const wavesCaughtCount = mutualWaves.length;
  const makeWaveTitle = `Make a wave (${makeWaveCount})`;
  const wavesCaughtTitle = `Waves caught (${wavesCaughtCount})`;

  return (
    <Screen
      scene="none"
      mark="wave"
      reserveBottom={tabClearance}
      style={styles.screen}
    >
      <View style={styles.half} accessibilityLabel={makeWaveTitle}>
        <SectionHeading
          title={makeWaveTitle}
          titleStyle={styles.ripplesHeading}
          motif="ripple"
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
          <PairRow accessibilityLabel="Make a wave list">
            {ripplesReceived.map((offer) => {
              const mySource = inboxOfferMyThumbSource(offer);
              const theirSource = inboxOfferTheirThumbSource(offer);
              const myUri =
                offer.myUri ??
                (mySource && typeof mySource === "object" && "uri" in mySource
                  ? (mySource.uri as string)
                  : null);
              const theirUri =
                offer.theirUri ??
                (theirSource && typeof theirSource === "object" && "uri" in theirSource
                  ? (theirSource.uri as string)
                  : null);
              const mine: Thumb = {
                uri: myUri,
                photoId: offer.myPhotoId,
                bundled: !myUri ? mySource : null,
                at: offer.createdAt,
              };
              const theirs: Thumb = {
                uri: theirUri,
                photoId: offer.theirPhotoId,
                bundled: !theirUri ? theirSource : null,
                at: offer.createdAt,
              };
              const [top, bottom] = orderPair(mine, theirs);
              return (
                <PairStackTile
                  key={offer.id}
                  top={top}
                  bottom={bottom}
                  onOpen={() => openOffer(offer)}
                />
              );
            })}
          </PairRow>
        )}
      </View>

      <View style={styles.half} accessibilityLabel={wavesCaughtTitle}>
        <SectionHeading
          title={wavesCaughtTitle}
          titleStyle={styles.wavesHeading}
          motif="wave"
        />

        {loadingWaves ? (
          <EmptyCard>
            <ActivityIndicator color={colors.waterMid} />
          </EmptyCard>
        ) : mutualWaves.length === 0 ? (
          <EmptyCard>
            <Txt tone="primary" center>
              No Waves caught yet
            </Txt>
            <Txt variant="quiet" tone="primary" center style={styles.emptyBody}>
              When someone matches back, their moment stays here. The map of
              where they happened is on the Map tab.
            </Txt>
          </EmptyCard>
        ) : (
          <PairRow accessibilityLabel="Waves caught list">
            {mutualWaves.map((wave) => {
              const mine: Thumb = {
                uri: wave.mine.uri,
                photoId: wave.mine.photoId,
                bundled: null,
                at: wave.mine.takenAt,
              };
              const theirs: Thumb = {
                uri: wave.theirs.uri,
                photoId: wave.theirs.photoId,
                bundled: null,
                at: wave.theirs.takenAt,
              };
              const [top, bottom] = orderPair(mine, theirs);
              return (
                <PairStackTile
                  key={wave.id}
                  top={top}
                  bottom={bottom}
                  onOpen={() => openWave(wave)}
                />
              );
            })}
          </PairRow>
        )}
      </View>
    </Screen>
  );
}

function SectionHeading({
  title,
  titleStyle,
  motif,
}: {
  title: string;
  titleStyle: object;
  motif: "ripple" | "wave";
}) {
  return (
    <Frost
      kind="card"
      intensity={68}
      style={styles.sectionFrost}
      contentStyle={[styles.sectionPad, styles.readableFill]}
    >
      <View style={styles.headingRow}>
        <View style={styles.motif} accessibilityElementsHidden>
          {motif === "ripple" ? (
            <RippleMark size={20} animated={false} color={colors.softAccent} />
          ) : (
            <WaveMark width={22} tintColor={colors.softAccent} />
          )}
        </View>
        <Txt variant="heading" style={[styles.sectionTitle, titleStyle]} accessibilityLabel={title}>
          {title}
        </Txt>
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

/** Horizontal strip with a faint trailing fade + chevron while more content remains. */
function PairRow({
  children,
  accessibilityLabel,
}: {
  children: React.ReactNode;
  accessibilityLabel: string;
}) {
  const [showHint, setShowHint] = useState(false);
  const layoutW = useRef(0);
  const contentW = useRef(0);
  const offsetX = useRef(0);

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

  return (
    <View style={styles.rowWrap}>
      <ScrollView
        horizontal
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
}: {
  uri: string | null | undefined;
  photoId: string;
  bundled: ImageSource | null;
  label: string;
}) {
  if (bundled) {
    return (
      <Image
        source={bundled}
        style={styles.momentThumb}
        contentFit="cover"
        accessibilityLabel={label}
      />
    );
  }
  return (
    <Photo
      uri={uri ?? null}
      ownPhotoId={uri ? undefined : photoId}
      quiet
      style={styles.momentThumb}
      accessibilityLabel={label}
    />
  );
}

/** Small icon-style box: two photos stacked vertically, no captions. */
function PairStackTile({
  top,
  bottom,
  onOpen,
}: {
  top: Thumb;
  bottom: Thumb;
  onOpen: () => void;
}) {
  return (
    <Pressable
      onPress={onOpen}
      accessibilityRole="button"
      accessibilityLabel="Open their moment"
      accessibilityHint="Opens the full-screen Wave layout"
      style={styles.tileHit}
    >
      <View style={styles.tile} accessibilityLabel="Matched photo pair">
        <PairThumb
          uri={top.uri}
          photoId={top.photoId}
          bundled={top.bundled}
          label="Earlier photo"
        />
        <PairThumb
          uri={bottom.uri}
          photoId={bottom.photoId}
          bundled={bottom.bundled}
          label="Later photo"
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
    marginBottom: space.sm,
  },
  sectionFrost: { marginBottom: space.sm, alignSelf: "stretch", flexShrink: 0 },
  sectionPad: {
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  headingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  },
  /** Faint softAccent line marks — ~18% so they never compete with photo pairs. */
  motif: { opacity: 0.18, width: 22, alignItems: "center", justifyContent: "center" },
  sectionTitle: { marginBottom: 0, flexShrink: 1 },
  ripplesHeading: { color: colors.rippleHeading },
  wavesHeading: { color: colors.waveHeading },
  rowWrap: { flex: 1, alignSelf: "stretch" },
  rowScroll: { flex: 1, alignSelf: "stretch" },
  rowContent: {
    paddingHorizontal: space.sm,
    paddingBottom: space.sm,
    alignItems: "center",
    gap: space.md,
  },
  scrollHint: {
    position: "absolute",
    right: 0,
    top: 0,
    bottom: space.sm,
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
  readableFill: {
    backgroundColor: colors.background,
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
  /** Separate wave/ripple box: rounded border; thumbs fill cover. */
  tile: {
    width: TILE_W,
    borderRadius: radius.md,
    overflow: "hidden",
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.waterSoft,
    gap: TILE_GAP,
  },
  momentThumb: {
    width: TILE_W,
    height: TILE_W,
    backgroundColor: colors.surface,
  },
});
