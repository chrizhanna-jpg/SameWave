import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as SystemUI from "expo-system-ui";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/Button";
import { SoftIconDisc } from "@/components/Frost";
import { Icon } from "@/components/Icon";
import { MATCH_RIPPLE_INK, RippleMark } from "@/components/RippleMark";
import { RippleSentSplash } from "@/components/RippleSentSplash";
import { Screen } from "@/components/Screen";
import { PhotoMetaChip } from "@/components/PhotoMetaChip";
import { Scrim } from "@/components/Scrim";
import { Txt } from "@/components/Txt";
import { WaveJoin } from "@/components/WaveJoin";
import { WaveMark } from "@/components/WaveMark";
import { errorKind } from "@/backend/types";
import { parseMatchStage } from "@/core/matchAdvance";
import {
  BUILD_87_MATCH_BUTTONS_SNAPPY_MARKER,
  MATCH_PASS_ACTIONS_REVEAL_MS,
} from "@/core/matchPassActions";
import { BUILD_89_NO_SKIP_FLASH_MARKER } from "@/core/matchSkipFlash";
import {
  MATCH_REPORT_DONE_LABEL,
  MATCH_REPORT_LABEL,
  MATCH_REPORT_PHOTO_MARKER,
  MATCH_REPORT_REASON,
  BUILD_91_MATCH_TAP_REPORT_MARKER,
  matchReportCandidatePhotoId,
  matchReportRevealVisible,
  toggleMatchReportReveal,
} from "@/core/matchReportPhoto";
import {
  BUILD_90_RIPPLE_AUTO_RETURN_MARKER,
  RIPPLE_SENT_CONFIRM_MS,
  applyRippleConfirmTimeout,
  createRippleConfirmController,
} from "@/core/rippleAutoReturn";
import { sceneFor } from "@/data/scenes";
import {
  MATCH_CANDIDATE_RESOLVE_MS,
  MATCH_PASS_BLUR_RADIUS,
  MATCH_PASS_MORPH_MS,
  MATCH_PREVIEW_CROSSFADE_MS,
} from "@/core/matchPassTransition";
import { deckPreviewUrlFromDisplay } from "@/core/photoBlurPreview";
import {
  needsAuthPhotoImageUrl,
  resolvePrefetchImageUrl,
} from "@/core/authenticatedImagePrefetch";
import {
  prefetchExpoImageUrl,
  prefetchImageSource,
} from "@/device/expoImagePrefetch";
import {
  prefetchMatchCandidateImages,
  prefetchMatchDeckLead,
} from "@/core/matchCandidatePrefetch";
import {
  matchAwaitingDeckBottomSide,
  shouldPaintMatchBottomPlaceholder,
} from "@/core/matchBottomPlaceholder";
import {
  matchCandidateBlurHoldSide,
  matchCandidatePhotoSide,
} from "@/core/matchCandidatePhotoSide";
import { cachedPhotoSource } from "@/core/cachedPhotoSource";
import {
  BUILD_88_NO_SKIP_RELOAD_MARKER,
  MATCH_BACKGROUND_BATCH_LIMIT,
  MATCH_FIRST_BATCH_LIMIT,
  appendUniqueCandidates,
  matchShowActions,
  shouldStartForegroundFetch,
  shouldTopUpDeck,
} from "@/core/matchDeckLoad";
import { MATCH } from "@/core/reach";
import { rankMatchCandidates } from "@/core/matchDeck";
import { fetchDailyTopicOverride } from "@/core/dailyTopicOverrideClient";
import { fetchMatchingConfig } from "@/core/matchingConfigClient";
import {
  demoInboxBuildEnabled,
  demoWaveIdForOffer,
  findOfferIncludingDemo,
  isDemoOfferId,
  mergeDemoInboxOffers,
} from "@/core/demoInbox";
import {
  asBundledImageSource,
  bundledSamplePhotoSource,
  findOfferIncludingPreview,
  inboxOfferMyThumbSource,
  inboxOfferTheirThumbSource,
  isPreviewOfferId,
  previewWaveIdForOffer,
  stripUiShotOfferPad,
  withOptionalSampleOffers,
} from "@/core/sampleOffers";
import {
  peekSamplePhotosToggle,
  readSamplePhotosToggle,
  subscribeSamplePhotosToggle,
  testPhotosBuildEnabled,
  withOptionalTestPhotos,
} from "@/core/testPhotos";
import type { Candidate, Wave } from "@/core/types";
import { startAnimatedWithSettle } from "@/core/animationSettle";
import {
  beginInboxAcceptFlight,
  BUILD_82_SHIP_MARKER,
  isInboxAcceptInFlight,
} from "@/core/inboxAcceptFlow";
import {
  isInboxDecisionRoute,
  resolveStickyInboxOffer,
  shouldSkipMatchCandidateFetch,
  waveIdAfterInboxAccept,
  type InboxOfferSnapshot,
} from "@/core/inboxDecisionSession";

void BUILD_82_SHIP_MARKER;
import { resolveInboxTopPhoto } from "@/core/inboxTopPhoto";
import { shouldPlayRippleReceiveCue } from "@/core/receiverCeremonyAudio";
import { pinMineUriForRemember } from "@/core/waveMineUri";
import { traceWavePhoto } from "@/core/wavePhotoTrace";
import {
  findWaveByPhotos,
  orientOfferForViewer,
} from "@/core/waves";
import { NATIVE_DRIVER } from "@/device/motion";
import { waveLayoutMetrics } from "@/device/waveLayoutMetrics";
import { isTopicSuggestion } from "@/data/topics";
import { playRipple, playWaveSwoosh } from "@/device/sound";
import { useAppState } from "@/state/AppState";
import { clearDraft } from "@/state/draft";
import { colors, layout, motion, space } from "@/theme";

/** Hide the light Android nav/root band while Match is full-bleed. */
const MATCH_CHROME = "#000000";

/** Exact empty copy Chris asked for — do not paraphrase. */
const EMPTY_COPY =
  "You're meant to match a photo here, but there are no photos to match right now. Please come back later.";

const ACTION_SIZE = 64;
/** Offer a Ripple glyph inside the disc — a bit larger, still fully inside. */
const MATCH_RIPPLE_MARK_SIZE = 54;
/** Visible labels under Match action discs (Build 77) — keep single-line on small screens. */
void BUILD_87_MATCH_BUTTONS_SNAPPY_MARKER;
/** Bundle marker: samewave-build-88-no-skip-reload-fast-first-batch */
void BUILD_88_NO_SKIP_RELOAD_MARKER;
/** Bundle marker: samewave-build-89-no-skip-flash */
void BUILD_89_NO_SKIP_FLASH_MARKER;
/** Bundle marker: samewave-match-hidden-report-photo */
void MATCH_REPORT_PHOTO_MARKER;
/** Bundle marker: samewave-build-90-ripple-auto-return */
void BUILD_90_RIPPLE_AUTO_RETURN_MARKER;
/** Bundle marker: samewave-build-91-match-tap-report */
void BUILD_91_MATCH_TAP_REPORT_MARKER;

const MATCH_PASS_LABEL = "Skip";
const MATCH_RIPPLE_LABEL = "Ripple";
const MATCH_WAVE_LABEL = "Wave";
/** Top-left close disc — same SoftIconDisc fill as the bottom actions. */
const CLOSE_SIZE = layout.iconButtonSize;

type LoadState = "loading" | "ready" | "empty" | "error";

/**
 * After uploading a moment: your photo on top, a live candidate below, joined by the
 * Wave seam. Full-bleed overlay: X + RippleMark (ripple stage) or X + WaveMark
 * (wave stage). Any action tap advances the bottom photo.
 *
 * Inbox decision (Ripples received → Match): `offerId` + `stage=wave` + `from=waves`.
 * Offer a Wave / Pass reuse the same SoftIconDisc chrome; no new card buttons.
 */
export default function MatchScreen() {
  const router = useRouter();
  const {
    photoId: rawId,
    stage: rawStage,
    from: rawFrom,
    offerId: rawOfferId,
  } = useLocalSearchParams<{
    photoId?: string;
    stage?: string;
    from?: string;
    offerId?: string;
  }>();
  const photoId = typeof rawId === "string" ? rawId : Array.isArray(rawId) ? rawId[0] : "";
  const offerIdRaw =
    typeof rawOfferId === "string" ? rawOfferId : Array.isArray(rawOfferId) ? rawOfferId[0] : "";
  const offerId = offerIdRaw ? stripUiShotOfferPad(offerIdRaw) : "";
  const stage = parseMatchStage(rawStage);
  const fromWaves =
    (typeof rawFrom === "string" ? rawFrom : Array.isArray(rawFrom) ? rawFrom[0] : "") ===
    "waves";
  const windowDims = useWindowDimensions();
  // Prefer live layout size so WaveJoin always fills the Match root (no bottom gap).
  // Seed from waveLayoutMetrics so the first paint matches capture crop aspect.
  const metrics = useMemo(
    () => waveLayoutMetrics(),
    [windowDims.width, windowDims.height],
  );
  const [bleedSize, setBleedSize] = useState(metrics);
  useEffect(() => {
    setBleedSize(metrics);
  }, [metrics]);
  const { width, height } = bleedSize;
  const insets = useSafeAreaInsets();
  const {
    ripples,
    waves,
    offers,
    backend,
    syncNow,
    recordMatchSeen,
    finishMatchLook,
    considerPushPrompt,
    markPostSendRippleOffered,
    postSendRippleOffered,
    postSendWaiting,
    sentThisSession,
    travelling,
    respondToOffer,
    rememberWave,
    countryCode,
    ownedPhotoIds,
  } = useAppState();
  /** After upload or offer, Match close/empty returns to Ripple — never Home. */
  const preferRippleOverHome =
    postSendRippleOffered || postSendWaiting || sentThisSession || travelling !== null;
  const liveInboxOffer = useMemo(
    () =>
      offerId
        ? (findOfferIncludingPreview(offers, offerId) ??
          findOfferIncludingDemo(offers, offerId))
        : null,
    [offerId, offers],
  );
  // Accept removes the offer from `offers` before Wave navigation finishes.
  // Keep a sticky snapshot so Match stays in inbox mode (never empty deck).
  const [inboxOfferSnapshot, setInboxOfferSnapshot] =
    useState<InboxOfferSnapshot | null>(null);
  useEffect(() => {
    if (!offerId) {
      setInboxOfferSnapshot(null);
      return;
    }
    if (liveInboxOffer) setInboxOfferSnapshot(liveInboxOffer);
  }, [offerId, liveInboxOffer]);
  const inboxOffer = useMemo(
    () =>
      resolveStickyInboxOffer({
        offerId,
        live: liveInboxOffer,
        snapshot: inboxOfferSnapshot,
      }),
    [offerId, liveInboxOffer, inboxOfferSnapshot],
  );
  const ownPhotoIds = ownedPhotoIds;
  /** Viewer-oriented sides — your photo always maps to top / mine fields. */
  const inboxOfferForUi = useMemo(
    () => (inboxOffer ? orientOfferForViewer(inboxOffer, ownPhotoIds) : null),
    [inboxOffer, ownPhotoIds],
  );
  const inboxDecision = isInboxDecisionRoute(offerId, inboxOffer);
  /** Receive cue once per offerId when opening Make a wave → Match. */
  const receiveCueFor = useRef<string | null>(null);
  useEffect(() => {
    if (!inboxDecision || !offerId) return;
    if (
      !shouldPlayRippleReceiveCue({
        offerId,
        alreadyPlayedForOfferId: receiveCueFor.current,
      })
    ) {
      return;
    }
    receiveCueFor.current = offerId;
    // Receiver hearing the incoming Ripple — same hand-in-water cue as Offer a Ripple.
    void playRipple();
  }, [inboxDecision, offerId]);
  // null = still reading toggle; never fetch until known (avoids empty-deck race).
  const [useSamples, setUseSamples] = useState<boolean | null>(() => {
    if (!testPhotosBuildEnabled()) return false;
    return peekSamplePhotosToggle();
  });
  const [samplesReady, setSamplesReady] = useState(
    () => !testPhotosBuildEnabled() || peekSamplePhotosToggle() !== null,
  );

  useEffect(() => {
    if (!testPhotosBuildEnabled()) {
      setUseSamples(false);
      setSamplesReady(true);
      return;
    }
    let cancelled = false;
    void readSamplePhotosToggle().then((on) => {
      if (cancelled) return;
      setUseSamples(on);
      setSamplesReady(true);
    });
    const stop = subscribeSamplePhotosToggle((on) => {
      setUseSamples(on);
      setSamplesReady(true);
    });
    return () => {
      cancelled = true;
      stop();
    };
  }, []);

  useFocusEffect(
    useCallback(() => {
      // Kill the baby-blue SystemUI / nav band under the photos.
      void SystemUI.setBackgroundColorAsync(MATCH_CHROME).catch(() => undefined);
      if (testPhotosBuildEnabled()) {
        void readSamplePhotosToggle().then((on) => {
          setUseSamples(on);
          setSamplesReady(true);
        });
      }
      return () => {
        void SystemUI.setBackgroundColorAsync(colors.background).catch(() => undefined);
      };
    }, []),
  );

  // When opening from Ripples received, route `photoId` is the offer's mine id.
  // Never fall back to ripples[0] (latest camera) while the offer list hydrates —
  // that painted the last capture on the top slot for ~1s (Chris 30 Nov).
  const ripple =
    ripples.find((r) => r.photoId === photoId) ??
    (offerId ? null : ripples[0] ?? null);
  // Prefer offer → route photoId. Do NOT prefer ripple?.photoId before route
  // photoId when offerId is set (that selected the last camera).
  const myPhotoId = offerId
    ? (inboxOfferForUi?.myPhotoId ??
      (typeof photoId === "string" ? photoId : "") ??
      "")
    : (inboxOfferForUi?.myPhotoId ?? ripple?.photoId ?? photoId);

  const [deck, setDeck] = useState<Candidate[]>([]);
  const [index, setIndex] = useState(0);
  const [load, setLoad] = useState<LoadState>("loading");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  /** Pass (X): keep this bottom photo blurred until the next one morphs in. */
  const [passOutgoing, setPassOutgoing] = useState<Candidate | null>(null);
  /** Builds 67–83: Skip/Ripple/Wave start visible when Match opens. */
  const [matchActionsRevealed, setMatchActionsRevealed] = useState(true);
  /** Build 90: "Your Ripple is out there" while the deck stays mounted. */
  const [rippleConfirmOn, setRippleConfirmOn] = useState(false);
  const matchActionsRevealTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Tap the candidate photo to reveal Report this photo; tap again to hide. */
  const [reportRevealed, setReportRevealed] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [reportDone, setReportDone] = useState(false);
  const [reportNote, setReportNote] = useState<string | null>(null);
  const reportingRef = useRef(false);
  const seenRef = useRef<string[]>([]);
  const finishedRef = useRef(false);
  const rippleConfirmIndexRef = useRef(0);
  const rippleConfirmCtrl = useRef<ReturnType<typeof createRippleConfirmController> | null>(
    null,
  );
  if (rippleConfirmCtrl.current === null) {
    rippleConfirmCtrl.current = createRippleConfirmController(
      {
        setTimeout: (fn, ms) => setTimeout(fn, ms),
        clearTimeout: (id) => clearTimeout(id as number),
      },
      RIPPLE_SENT_CONFIRM_MS,
    );
  }
  const loadGen = useRef(0);
  const bottomPulse = useRef(new Animated.Value(1)).current;
  const passOutgoingOpacity = useRef(new Animated.Value(1)).current;
  const passMorphing = useRef(false);

  const pulseBottom = useCallback(() => {
    bottomPulse.setValue(0.92);
    Animated.timing(bottomPulse, {
      toValue: 1,
      duration: motion.fadeQuick,
      useNativeDriver: NATIVE_DRIVER,
    }).start();
  }, [bottomPulse]);

  const clearMatchActionsRevealTimer = useCallback(() => {
    if (matchActionsRevealTimer.current) {
      clearTimeout(matchActionsRevealTimer.current);
      matchActionsRevealTimer.current = null;
    }
  }, []);

  const revealMatchActions = useCallback(() => {
    clearMatchActionsRevealTimer();
    setMatchActionsRevealed(true);
  }, [clearMatchActionsRevealTimer]);

  const scheduleMatchActionsFallbackReveal = useCallback(() => {
    clearMatchActionsRevealTimer();
    matchActionsRevealTimer.current = setTimeout(() => {
      matchActionsRevealTimer.current = null;
      revealMatchActions();
    }, MATCH_PASS_ACTIONS_REVEAL_MS);
  }, [clearMatchActionsRevealTimer, revealMatchActions]);

  const beginPassHold = useCallback(
    (current: Candidate) => {
      setMatchActionsRevealed(false);
      scheduleMatchActionsFallbackReveal();
      passMorphing.current = false;
      passOutgoingOpacity.setValue(1);
      setPassOutgoing(current);
    },
    [passOutgoingOpacity, scheduleMatchActionsFallbackReveal],
  );
  const beginPassHoldRef = useRef(beginPassHold);
  beginPassHoldRef.current = beginPassHold;
  const pulseBottomRef = useRef(pulseBottom);
  pulseBottomRef.current = pulseBottom;

  const finishPassMorph = useCallback(
    (_opts?: { revealActions?: boolean }) => {
      // Morph complete (~280ms) always shows the buttons and cancels the 500ms safety timer.
      revealMatchActions();
      setPassOutgoing(null);
      passMorphing.current = false;
      // Leave opacity at 0. beginPassHold sets 1 only when the next Skip starts.
    },
    [revealMatchActions],
  );

  const onIncomingSoftReady = useCallback(() => {
    if (!passOutgoing || passMorphing.current) return;
    passMorphing.current = true;
    // Always clear the Pass hold — Remove animations can stop with finished=false.
    startAnimatedWithSettle(
      Animated.timing(passOutgoingOpacity, {
        toValue: 0,
        duration: MATCH_PASS_MORPH_MS,
        useNativeDriver: NATIVE_DRIVER,
      }),
      () => {
        passOutgoingOpacity.setValue(0);
        finishPassMorph();
      },
    );
  }, [finishPassMorph, passOutgoing, passOutgoingOpacity]);

  useEffect(() => () => clearMatchActionsRevealTimer(), [clearMatchActionsRevealTimer]);
  useEffect(() => () => rippleConfirmCtrl.current?.cancel(), []);

  const onCandidatePhotoPress = useCallback(() => {
    setReportRevealed((revealed) => toggleMatchReportReveal(revealed));
  }, []);

  useEffect(() => {
    if (!reportNote) return;
    const timer = setTimeout(() => setReportNote(null), 1600);
    return () => clearTimeout(timer);
  }, [reportNote]);

  const ownIds = useMemo(() => [...ownedPhotoIds], [ownedPhotoIds]);
  const offeredIds = ripple?.reach.offeredIds;
  const excludeBase = useMemo(
    () => [
      ...ownIds,
      ...(offeredIds ?? []),
      ...waves.flatMap((w) => [w.mine.photoId, w.theirs.photoId]),
    ],
    [ownIds, offeredIds, waves],
  );
  const rippleRef = useRef(ripple);
  rippleRef.current = ripple;
  const excludeBaseRef = useRef(excludeBase);
  excludeBaseRef.current = excludeBase;
  const ownIdsRef = useRef(ownIds);
  ownIdsRef.current = ownIds;
  const countryCodeRef = useRef(countryCode);
  countryCodeRef.current = countryCode;
  const samplesReadyRef = useRef(samplesReady);
  samplesReadyRef.current = samplesReady;
  const useSamplesRef = useRef(useSamples);
  useSamplesRef.current = useSamples;
  const backendRef = useRef(backend);
  backendRef.current = backend;
  const myPhotoIdRef = useRef(myPhotoId);
  myPhotoIdRef.current = myPhotoId;
  const offerIdRef = useRef(offerId);
  offerIdRef.current = offerId;
  const deckRef = useRef(deck);
  deckRef.current = deck;
  const loadRef = useRef(load);
  loadRef.current = load;
  const fetchedForPhotoId = useRef<string | null>(null);
  const foregroundInFlight = useRef<string | null>(null);
  const backgroundInFlight = useRef(false);

  /** Pin their moment as the only candidate when deciding a Ripple received. */
  useEffect(() => {
    if (!inboxOfferForUi) return;
    const theirSource = inboxOfferTheirThumbSource(inboxOfferForUi);
    let theirUri =
      inboxOfferForUi.theirUri ??
      (theirSource && typeof theirSource === "object" && "uri" in theirSource
        ? (theirSource.uri as string)
        : null);
    // Preview web shots: catalog URI can be empty before Metro resolves.
    if (
      !theirUri &&
      isPreviewOfferId(inboxOfferForUi.id) &&
      typeof window !== "undefined"
    ) {
      theirUri = new URL(
        "/assets/assets/test-photos/02-coffee-hands.jpg",
        window.location.origin,
      ).href;
    }
    const pinned: Candidate = {
      id: inboxOfferForUi.theirPhotoId,
      score: 1,
      uri: theirUri ?? "",
      createdAt: inboxOfferForUi.createdAt,
      theme: inboxOfferForUi.theirTopic ?? null,
      emotion: inboxOfferForUi.theirEmotion ?? null,
      wavedAtYou: true,
    };
    setDeck([pinned]);
    setIndex(0);
    setLoad("ready");
  }, [inboxOfferForUi]);

  const rankPage = useCallback(
    async (limit: number, extraExclude: string[]) => {
      const rippleNow = rippleRef.current;
      if (!rippleNow) return [] as Candidate[];
      const excludeNow = [...excludeBaseRef.current, ...seenRef.current, ...extraExclude];
      const emotion = rippleNow.emotion ?? null;
      const musicGenre = rippleNow.vibe ?? null;
      const rawTopic = rippleNow.topic ?? rippleNow.theme ?? null;
      const topic = isTopicSuggestion(rawTopic) ? null : rawTopic;
      const [, matching] = await Promise.all([
        fetchDailyTopicOverride(),
        fetchMatchingConfig(),
      ]);
      const pageRows = await backendRef.current.findCandidates({
        theme: topic ?? "",
        tags: rippleNow.tags,
        subjects: rippleNow.subjects,
        emotion,
        musicGenre,
        voterPhotoId: myPhotoIdRef.current || null,
        limit,
        excludeIds: excludeNow.slice(-200),
      });
      const ranked = rankMatchCandidates(pageRows, { emotion, topic }, {
        excludeIds: excludeNow,
        ownPhotoIds: ownIdsRef.current,
        countryCode: countryCodeRef.current,
        matching,
      });
      const preferTopic = topic ?? rippleNow.theme ?? null;
      const lastSeen = seenRef.current[seenRef.current.length - 1] ?? null;
      return withOptionalTestPhotos(ranked, {
        useSamplePhotos: useSamplesRef.current === true,
        excludeIds: excludeNow,
        preferTopic,
        avoidPhotoId: lastSeen,
      });
    },
    [],
  );

  const loadBackground = useCallback(
    async (limit: number, gen: number, knownIds: readonly string[]) => {
      if (backgroundInFlight.current) return;
      backgroundInFlight.current = true;
      try {
        const more = await rankPage(limit, [...knownIds]);
        if (gen !== loadGen.current) return;
        setDeck((prev) => {
          const next = appendUniqueCandidates(prev, more);
          return next.length === prev.length ? prev : next;
        });
        setLoad((current) => (more.length > 0 && current === "empty" ? "ready" : current));
      } catch {
        // Background fill is best-effort. The card on screen stays put.
      } finally {
        backgroundInFlight.current = false;
      }
    },
    [rankPage],
  );

  const loadInitial = useCallback(
    async (force: boolean) => {
      const photoId = myPhotoIdRef.current;
      if (
        shouldSkipMatchCandidateFetch({
          offerId: offerIdRef.current,
          finished: finishedRef.current,
        })
      ) {
        return;
      }
      if (!samplesReadyRef.current || useSamplesRef.current === null) return;
      if (
        !shouldStartForegroundFetch({
          myPhotoId: photoId,
          fetchedForPhotoId: fetchedForPhotoId.current,
          inFlightPhotoId: foregroundInFlight.current,
          retry: force,
        })
      ) {
        return;
      }
      if (!photoId) {
        setLoad("empty");
        setDeck([]);
        return;
      }
      const rippleNow = rippleRef.current;
      // Ripple row may still be hydrating. Do not mark this photo fetched yet.
      if (!rippleNow) return;
      const gen = ++loadGen.current;
      foregroundInFlight.current = photoId;
      const showing = loadRef.current === "ready" && deckRef.current.length > 0;
      if (!showing) {
        setLoad("loading");
        setProblem(null);
      }
      try {
        const withSamples = await rankPage(MATCH_FIRST_BATCH_LIMIT, []);
        if (gen !== loadGen.current) return;
        if (withSamples.length > 0) {
          prefetchMatchDeckLead({
            deck: withSamples,
            previewUrl: deckPreviewUrlFromDisplay,
            warmPublicUrl: prefetchExpoImageUrl,
          });
        }
        setDeck(withSamples);
        setIndex(0);
        setLoad(withSamples.length === 0 ? "empty" : "ready");
        fetchedForPhotoId.current = photoId;
        if (photoId) {
          void loadBackground(
            MATCH_BACKGROUND_BATCH_LIMIT,
            gen,
            withSamples.map((card) => card.id),
          );
        }
      } catch (error) {
        if (gen !== loadGen.current) return;
        const rippleFail = rippleRef.current;
        const preferTopic = rippleFail?.topic ?? rippleFail?.theme ?? null;
        const lastSeen = seenRef.current[seenRef.current.length - 1] ?? null;
        const samplesOnly = withOptionalTestPhotos([], {
          useSamplePhotos: useSamplesRef.current === true,
          excludeIds: [...excludeBaseRef.current, ...seenRef.current],
          preferTopic,
          avoidPhotoId: lastSeen,
        });
        if (samplesOnly.length > 0) {
          setDeck(samplesOnly);
          setIndex(0);
          setLoad("ready");
          fetchedForPhotoId.current = photoId;
          return;
        }
        setLoad("error");
        setProblem(
          errorKind(error) === "unreachable"
            ? "Can't reach SameWave right now. Try again in a moment."
            : "Couldn't load photos to match. Please try again.",
        );
      } finally {
        if (foregroundInFlight.current === photoId) foregroundInFlight.current = null;
      }
    },
    [loadBackground, rankPage],
  );

  const ripplePhotoId = ripple?.photoId ?? "";
  // Build 88: recording a seen photo mutates offeredIds on the same ripple.
  // Key the open fetch on photo id only — not the ripple object. Retry calls loadInitial(true).
  useEffect(() => {
    void loadInitial(false);
  }, [myPhotoId, ripplePhotoId, loadInitial]);

  useEffect(() => {
    if (!samplesReady || useSamples === null) return;
    void loadInitial(false);
  }, [samplesReady, useSamples, loadInitial]);

  useEffect(() => {
    if (
      !shouldTopUpDeck({
        load,
        deckLength: deck.length,
        index,
        backgroundInFlight: backgroundInFlight.current,
      })
    ) {
      return;
    }
    void loadBackground(
      MATCH.pageSize,
      loadGen.current,
      deck.map((card) => card.id),
    );
  }, [deck.length, index, load, loadBackground]);

  const retryDeck = useCallback(() => {
    fetchedForPhotoId.current = null;
    foregroundInFlight.current = null;
    void loadInitial(true);
  }, [loadInitial]);

  // If the screen unmounts (close, Wave ceremony, or app background kill path),
  // count the first look and remember photos already shown.
  useEffect(() => {
    return () => {
      if (!finishedRef.current && myPhotoId) {
        finishedRef.current = true;
        finishMatchLook(myPhotoId, seenRef.current);
      }
    };
  }, [finishMatchLook, myPhotoId]);

  const close = useCallback(async () => {
    rippleConfirmCtrl.current?.cancel();
    setRippleConfirmOn(false);
    if (!finishedRef.current && myPhotoId) {
      finishedRef.current = true;
      finishMatchLook(myPhotoId, seenRef.current);
    }
    // End Home Today's topic reinforcing heading when leaving Match.
    clearDraft();
    // Inbox tap opens Match with from=waves — SoftIconDisc X returns there.
    if (fromWaves) {
      router.replace("/waves");
      return;
    }
    // After upload / Offer a Ripple: return to Ripple — never /home.
    // (replace→Match leaves no back stack; the old fallback was /home —
    // Chris's "sends me home" bug.) Splash only shows when postSendWaiting
    // was armed by Offer a Ripple; otherwise Ripple compose is empty.
    if (preferRippleOverHome) {
      router.replace("/ripple");
      return;
    }
    if (router.canGoBack()) router.back();
    else router.replace("/home");
  }, [
    finishMatchLook,
    myPhotoId,
    router,
    fromWaves,
    preferRippleOverHome,
  ]);

  const advance = useCallback(
    (fromId: string) => {
      seenRef.current = [...new Set([...seenRef.current, fromId])];
      recordMatchSeen(myPhotoId, [fromId]);
      pulseBottom();
      const next = index + 1;
      if (next < deck.length) {
        setIndex(next);
        return;
      }
      // End of this page — ask the server for more (and keep sample fixtures).
      void (async () => {
        setBusy(true);
        const gen = ++loadGen.current;
        const samplesOn = useSamples === true;
        const preferTopic =
          (isTopicSuggestion(ripple?.topic ?? null) ? null : ripple?.topic) ??
          ripple?.theme ??
          null;
        // Preview: rotate samples immediately so Pass never waits on a hung API
        // (and never re-leads with the card we just skipped).
        const samplesOnly = withOptionalTestPhotos([], {
          useSamplePhotos: samplesOn,
          excludeIds: [...excludeBase, ...seenRef.current],
          preferTopic,
          avoidPhotoId: fromId,
        });
        const applyDeck = (more: Candidate[]) => {
          if (gen !== loadGen.current) return;
          if (more.length === 0) {
            setDeck([]);
            setIndex(0);
            setLoad("empty");
            return;
          }
          setDeck(more);
          setIndex(0);
          setLoad("ready");
          // Recycled lead matched the outgoing id — release hold or Match spins.
          if (more[0]?.id === fromId) finishPassMorph({ revealActions: true });
        };
        try {
          const emotion = ripple?.emotion ?? null;
          const musicGenre = ripple?.vibe ?? null;
          const rawTopic = ripple?.topic ?? ripple?.theme ?? null;
          const topic = isTopicSuggestion(rawTopic) ? null : rawTopic;
          const matching = await fetchMatchingConfig();
          const FIND_MS = 2500;
          const pageRows = await Promise.race([
            backend.findCandidates({
              theme: topic ?? "",
              tags: ripple?.tags ?? [],
              subjects: ripple?.subjects ?? [],
              emotion,
              musicGenre,
              voterPhotoId: myPhotoId || null,
              limit: MATCH.pageSize,
              excludeIds: [...excludeBase, ...seenRef.current].slice(-200),
            }),
            new Promise<never>((_, reject) => {
              setTimeout(() => reject(new Error("find-timeout")), FIND_MS);
            }),
          ]);
          const ranked = rankMatchCandidates(pageRows, { emotion, topic }, {
            excludeIds: [...excludeBase, ...seenRef.current],
            ownPhotoIds: ownIds,
            countryCode,
            matching,
          });
          const more = withOptionalTestPhotos(ranked, {
            useSamplePhotos: samplesOn,
            excludeIds: [...excludeBase, ...seenRef.current],
            preferTopic: topic ?? ripple?.theme ?? null,
            avoidPhotoId: fromId,
          });
          applyDeck(more.length > 0 ? more : samplesOnly);
        } catch {
          applyDeck(samplesOnly);
        } finally {
          setBusy(false);
        }
      })();
    },
    [
      backend,
      deck.length,
      excludeBase,
      finishPassMorph,
      index,
      myPhotoId,
      ownIds,
      pulseBottom,
      recordMatchSeen,
      ripple,
      useSamples,
    ],
  );

  const isSample = (id: string) => {
    if (process.env.EXPO_PUBLIC_TEST_PHOTOS !== "1") return false;
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { isSamplePhotoId } = require("../assets/test-photos/sampleIds") as {
      isSamplePhotoId: (value: string) => boolean;
    };
    return isSamplePhotoId(id);
  };

  const onPass = async () => {
    if (rippleConfirmOn) return;
    const current = deck[index];
    if (!current || busy || load !== "ready") return;
    setBusy(true);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);

    // Step 5 ✕: dismiss this pending ripple → next one, else close Match.
    if (inboxDecision && offerId) {
      // Stay out of the capture deck while the offer row is removed.
      finishedRef.current = true;
      try {
        await respondToOffer(offerId, "different");
      } catch {
        finishedRef.current = false;
        setBusy(false);
        setProblem("Couldn't pass on that moment. Please try again.");
        return;
      }
      setBusy(false);
      const remaining = (
        demoInboxBuildEnabled()
          ? mergeDemoInboxOffers(offers)
          : withOptionalSampleOffers(offers, { useSampleData: useSamples === true })
      ).filter((offer) => {
        if (offer.id === offerId) return false;
        // Keep preview fixtures visible even when a prior Wave used the same
        // sample photo ids (persisted waves must not empty the preview inbox).
        if (isPreviewOfferId(offer.id) || isDemoOfferId(offer.id)) return true;
        return !findWaveByPhotos(waves, offer.myPhotoId, offer.theirPhotoId);
      });
      const next = remaining[0];
      if (next) {
        finishedRef.current = false;
        router.replace({
          pathname: "/match",
          params: {
            photoId: next.myPhotoId,
            from: "waves",
            stage: "wave",
            offerId: next.id,
          },
        });
      } else {
        router.replace("/(tabs)/waves");
      }
      return;
    }

    // Blur current bottom immediately — never flash the black Match chrome.
    beginPassHold(current);
    // Advance on the local deck first; pass API must not block the next preview.
    advance(current.id);
    if (!isSample(current.id)) {
      void backend.pass(current.id, myPhotoId || undefined).catch(() => undefined);
    }
    setBusy(false);
  };

  const goHomeFromRippleConfirm = useCallback(() => {
    if (!finishedRef.current && myPhotoIdRef.current) {
      finishedRef.current = true;
      finishMatchLook(myPhotoIdRef.current, seenRef.current);
    }
    clearDraft();
    router.replace("/home");
  }, [finishMatchLook, router]);
  const goHomeRef = useRef(goHomeFromRippleConfirm);
  goHomeRef.current = goHomeFromRippleConfirm;

  const showRippleSentConfirm = useCallback((atIndex: number) => {
    rippleConfirmIndexRef.current = atIndex;
    setRippleConfirmOn(true);
    rippleConfirmCtrl.current?.arm(() => {
      const at = rippleConfirmIndexRef.current;
      const latest = deckRef.current;
      const plan = applyRippleConfirmTimeout({
        cancelled: false,
        deckLength: latest.length,
        index: at,
      });
      setRippleConfirmOn(false);
      if (plan.navigate !== "matching" || plan.nextIndex == null) {
        goHomeRef.current();
        return;
      }
      const current = latest[at];
      if (!current) {
        goHomeRef.current();
        return;
      }
      // Next card is already in this deck. Do not refetch or set load to loading.
      beginPassHoldRef.current(current);
      pulseBottomRef.current();
      setIndex(plan.nextIndex);
    });
  }, []);

  const onRippleConfirmHome = useCallback(() => {
    rippleConfirmCtrl.current?.dismiss(() => {
      setRippleConfirmOn(false);
      goHomeFromRippleConfirm();
    });
  }, [goHomeFromRippleConfirm]);

  useEffect(() => {
    if (!rippleConfirmOn) return;
    const timer = setTimeout(() => void considerPushPrompt("post-ripple"), 1200);
    return () => clearTimeout(timer);
  }, [rippleConfirmOn, considerPushPrompt]);

  const onMatch = async () => {
    if (rippleConfirmOn) return;
    const current = deck[index];
    if (!current || busy || load !== "ready" || !myPhotoId) return;
    setBusy(true);
    // Ripple = soft hand-in-water. Offer a Wave = same ocean swell as app launch
    // and Wave ceremony pulse (wave-swoosh.mp3).
    if (stage === "wave" || inboxDecision) void playWaveSwoosh();
    else void playRipple();
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);

    // Ripples received: Offer a Wave accepts → Wave ceremony (never empty Match).
    if (inboxDecision && offerId) {
      // Mark finished before the offer row disappears so loadDeck cannot paint
      // the capture empty-state over this inbox session.
      finishedRef.current = true;
      const theirPhotoId = inboxOfferForUi?.theirPhotoId ?? current.id;
      try {
        await respondToOffer(offerId, "same");
      } catch (error) {
        finishedRef.current = false;
        setBusy(false);
        setProblem(
          errorKind(error) === "unreachable"
            ? "Can't reach SameWave right now. Try again in a moment."
            : "That match didn't go. Please try again.",
        );
        return;
      }
      finishMatchLook(myPhotoId, seenRef.current);
      beginInboxAcceptFlight({
        offerId,
        myPhotoId,
        theirPhotoId,
      });
      const previewWaveId = isPreviewOfferId(offerId)
        ? previewWaveIdForOffer(offerId)
        : isDemoOfferId(offerId)
          ? demoWaveIdForOffer(offerId)
          : null;
      // Use optimistic/local Wave immediately — never block on sync (Waves tab flash).
      let formed = findWaveByPhotos(waves, myPhotoId, theirPhotoId);
      const pinnedMine = pinMineUriForRemember(
        formed?.mine.photoId ?? myPhotoId,
        myPhotoId ? myUri : null,
        formed?.mine.uri ?? myUri,
        ripples,
      );
      const pinnedTheirsUri =
        theirPhotoId && current.uri
          ? current.uri
          : formed?.theirs.uri ?? inboxOfferForUi?.theirUri ?? null;
      const optimistic: Wave =
        formed ??
        ({
          id: offerId,
          formedAt: new Date().toISOString(),
          startedByMe: false,
          mine: {
            photoId: myPhotoId,
            uri: pinnedMine,
            countryCode: null,
            captureCountryCode: null,
            countrySource: null,
            takenAt: null,
            theme: null,
            emotion: null,
          },
          theirs: {
            photoId: theirPhotoId,
            uri: pinnedTheirsUri,
            countryCode: inboxOfferForUi?.theirCountryCode ?? null,
            captureCountryCode: inboxOfferForUi?.theirCountryCode ?? null,
            countrySource: null,
            takenAt: null,
            theme: inboxOfferForUi?.theirTopic ?? null,
            emotion: inboxOfferForUi?.theirEmotion ?? null,
          },
        } satisfies Wave);
      const pinned: Wave = {
        ...optimistic,
        mine: { ...optimistic.mine, uri: pinnedMine },
        theirs: {
          ...optimistic.theirs,
          uri: pinnedTheirsUri ?? optimistic.theirs.uri,
        },
      };
      traceWavePhoto("match.inboxAccept.remember", {
        waveId: pinned.id,
        minePhotoId: pinned.mine.photoId,
        uri: pinnedMine,
        detail: `myPhotoId=${myPhotoId} formed=${Boolean(formed)}`,
      });
      rememberWave(pinned);
      formed = pinned;
      const waveId = waveIdAfterInboxAccept({
        offerId,
        previewWaveId,
        formedWaveId: formed?.id ?? null,
      });
      setBusy(false);
      router.replace({
        pathname: "/wave/[id]",
        params: { id: waveId, from: "" },
      });
      if (!previewWaveId) {
        void (async () => {
          try {
            await syncNow({ force: true });
            const fresh = await backend.listWaves();
            const synced = findWaveByPhotos(fresh, myPhotoId, theirPhotoId);
            if (!synced) return;
            const mineUri = pinMineUriForRemember(
              synced.mine.photoId,
              myPhotoId && synced.mine.photoId === myPhotoId ? myUri : null,
              synced.mine.uri,
              ripples,
            );
            rememberWave({
              ...synced,
              mine: { ...synced.mine, uri: mineUri },
              theirs: {
                ...synced.theirs,
                uri:
                  theirPhotoId &&
                  synced.theirs.photoId === theirPhotoId &&
                  current.uri
                    ? current.uri
                    : synced.theirs.uri,
              },
            });
          } catch {
            // Optimistic Wave + next sync will catch up.
          }
        })();
      }
      return;
    }

    // Sample fixtures: no server offer, but Offer still counts as a Ripple send.
    // Build 90: confirm on Match, then the next candidate. Do not leave the deck.
    if (isSample(current.id)) {
      seenRef.current = [...new Set([...seenRef.current, current.id])];
      recordMatchSeen(myPhotoId, [current.id]);
      setBusy(false);
      showRippleSentConfirm(index);
      return;
    }

    let result: "waiting" | "wave" | "skipped" = "waiting";
    try {
      result = await backend.offer(myPhotoId, current.id);
    } catch (error) {
      setBusy(false);
      setProblem(
        errorKind(error) === "unreachable"
          ? "Can't reach SameWave right now. Try again in a moment."
          : "That match didn't go. Please try again.",
      );
      return;
    }
    // A Wave keeps the celebration. A Ripple stays on this deck (Build 90).
    if (result === "wave") {
      // Offer = send a Ripple — leave Match for the Wave ceremony.
      markPostSendRippleOffered();
      seenRef.current = [...new Set([...seenRef.current, current.id])];
      recordMatchSeen(myPhotoId, [current.id]);
      finishedRef.current = true;
      finishMatchLook(myPhotoId, seenRef.current);
      let formed = findWaveByPhotos(waves, myPhotoId, current.id);
      try {
        await syncNow({ force: true });
        const fresh = await backend.listWaves();
        formed = findWaveByPhotos(fresh, myPhotoId, current.id) ?? formed;
      } catch {
        // Waves list catches up on the next sync / Waves tab focus.
      }
      if (formed) {
        const pinnedMine = pinMineUriForRemember(
          formed.mine.photoId,
          myPhotoId && formed.mine.photoId === myPhotoId ? myUri : null,
          formed.mine.uri,
          ripples,
        );
        traceWavePhoto("match.offer.remember", {
          waveId: formed.id,
          minePhotoId: formed.mine.photoId,
          uri: pinnedMine,
          detail: `myUri=${myUri ? "set" : "null"} myPhotoId=${myPhotoId}`,
          rejected: Boolean(myUri && pinnedMine !== myUri),
        });
        rememberWave({
          ...formed,
          mine: {
            ...formed.mine,
            uri: pinnedMine,
          },
          theirs: {
            ...formed.theirs,
            uri:
              current.id && formed.theirs.photoId === current.id && current.uri
                ? current.uri
                : formed.theirs.uri,
          },
        });
      }
      setBusy(false);
      if (formed) {
        router.replace({
          pathname: "/wave/[id]",
          params: { id: formed.id, from: "" },
        });
      } else {
        router.replace("/ripple");
      }
      return;
    }

    setBusy(false);
    seenRef.current = [...new Set([...seenRef.current, current.id])];
    recordMatchSeen(myPhotoId, [current.id]);
    showRippleSentConfirm(index);
  };

  const onReportCandidate = async () => {
    const current = deck[index];
    if (!current || busy || load !== "ready" || rippleConfirmOn) return;
    if (reportingRef.current || reportDone) return;
    const photoId = matchReportCandidatePhotoId(current.id, myPhotoId);
    if (!photoId) return;
    reportingRef.current = true;
    setReporting(true);
    setBusy(true);
    try {
      if (!isSample(photoId)) {
        await backend.reportPhoto(photoId, MATCH_REPORT_REASON);
      }
      setReportDone(true);
      setReportRevealed(false);
      setReportNote(MATCH_REPORT_DONE_LABEL);

      // Inbox: report their photo, then leave this offer the same way Skip does.
      if (inboxDecision && offerId) {
        setBusy(false);
        setReporting(false);
        reportingRef.current = false;
        setReportDone(false);
        await onPass();
        return;
      }

      // Same local Skip morph — no /photos/candidates reload, load stays ready.
      beginPassHold(current);
      advance(current.id);
      if (!isSample(current.id)) {
        void backend.pass(current.id, myPhotoId || undefined).catch(() => undefined);
      }
      setBusy(false);
      setReporting(false);
      reportingRef.current = false;
      setReportDone(false);
    } catch {
      setBusy(false);
      setReporting(false);
      reportingRef.current = false;
      setProblem("Couldn't report that photo. Please try again.");
    }
  };

  // Keep painting the deck row while a refresh sets load=loading — never blank
  // the bottom to the dark placeholder if we already know the next id.
  const candidate = deck[index] ?? null;
  useEffect(() => {
    setReportRevealed(false);
    setReportDone(false);
    setReporting(false);
    reportingRef.current = false;
  }, [candidate?.id]);
  const empty = load === "empty" || (load === "ready" && !candidate);
  // Hide match/skip when there's nothing to act on — dead buttons confuse people.
  const showActions = matchShowActions({
    load,
    hasCandidate: Boolean(candidate),
    actionsRevealed: matchActionsRevealed,
  });
  const showReportReveal = matchReportRevealVisible({
    revealed: reportRevealed,
    hasCandidate: Boolean(candidate),
    load,
    actionsVisible: showActions && !rippleConfirmOn,
  });
  // Prefer on-device photo first — Ripples received top must not flash black.
  const myThumb = inboxOfferForUi ? inboxOfferMyThumbSource(inboxOfferForUi) : null;
  const myThumbUri =
    myThumb && typeof myThumb === "object" && myThumb !== null && "uri" in myThumb
      ? String((myThumb as { uri: string }).uri)
      : null;
  const myBundled =
    myThumb != null && (typeof myThumb === "number" || (typeof myThumb === "object" && !("uri" in myThumb)))
      ? myThumb
      : null;

  const inboxTop = useMemo(
    () =>
      offerId
        ? resolveInboxTopPhoto({
            offerId,
            offer: inboxOfferForUi,
            routePhotoId: typeof photoId === "string" ? photoId : null,
            ripples,
            ownPhotoIds,
            thumbUri: myThumbUri,
          })
        : null,
    [offerId, inboxOfferForUi, photoId, ripples, ownPhotoIds, myThumbUri],
  );

  const myUri = offerId
    ? (inboxTop?.withhold ? null : (inboxTop?.uri ?? null))
    : (ripples.find((r) => r.photoId === myPhotoId)?.localUri ??
      ripple?.localUri ??
      inboxOfferForUi?.myUri ??
      myThumbUri ??
      null);

  // Preview Metro: every top-slot decision for Ripples received (never during render).
  useEffect(() => {
    if (!offerId) return;
    traceWavePhoto("match.inboxTopRender", {
      waveId: offerId,
      minePhotoId: myPhotoId || null,
      uri: myUri,
      detail: `withhold=${inboxTop?.withhold ?? false} ${inboxTop?.detail ?? "n/a"} bundled=${Boolean(myBundled)}`,
      rejected: Boolean(
        myUri &&
          /^(file|content):/i.test(myUri) &&
          inboxTop?.detail !== "owned-local" &&
          inboxTop?.detail !== "thumb",
      ),
    });
  }, [offerId, myPhotoId, myUri, inboxTop?.withhold, inboxTop?.detail, myBundled]);

  // Prefetch top + bottom together so the top is not slower than the bottom.
  useEffect(() => {
    if (!offerId || !inboxOfferForUi) return;
    const their = inboxOfferTheirThumbSource(inboxOfferForUi);
    const theirUri =
      inboxOfferForUi.theirUri ??
      (their && typeof their === "object" && "uri" in their ? String(their.uri) : null);
    const warmUri = (uri: string | null | undefined, photoId?: string | null) => {
      if (!uri?.trim()) return;
      if (needsAuthPhotoImageUrl(resolvePrefetchImageUrl(uri))) {
        if (photoId) {
          void cachedPhotoSource(backend, photoId).then((src) => prefetchImageSource(src));
        }
        return;
      }
      prefetchExpoImageUrl(uri);
    };
    warmUri(myUri, myPhotoId || undefined);
    warmUri(theirUri, inboxOfferForUi.theirPhotoId || undefined);
    if (!myUri && myPhotoId) {
      void cachedPhotoSource(backend, myPhotoId).then((src) => prefetchImageSource(src));
    }
    if (!theirUri && inboxOfferForUi.theirPhotoId) {
      void cachedPhotoSource(backend, inboxOfferForUi.theirPhotoId).then((src) =>
        prefetchImageSource(src),
      );
    }
  }, [offerId, inboxOfferForUi, myUri, myPhotoId, backend]);

  // Warm deck-preview + HD for the next one or two bottom candidates while you decide.
  useEffect(() => {
    if (deck.length === 0) return;
    prefetchMatchCandidateImages({
      deck,
      startIndex: index,
      count: 3,
      previewUrl: deckPreviewUrlFromDisplay,
      warmPublicUrl: prefetchExpoImageUrl,
    });
  }, [deck, index, load]);

  const bottomSideFor = (row: Candidate, opts: { holdBlur?: boolean; incoming?: boolean }) => {
    const sampleRow = isSample(row.id);
    const sampleOrInbox = sampleRow || inboxDecision;
    // Bundled JPEG for sample/inbox their side — mirror top `myBundled` when no uri.
    const theirBundled = inboxDecision && inboxOfferForUi
      ? asBundledImageSource(inboxOfferTheirThumbSource(inboxOfferForUi))
      : sampleRow
        ? asBundledImageSource(bundledSamplePhotoSource(row.id))
        : null;
    const rowUri = row.uri && row.uri.length > 0 ? row.uri : null;
    const base = sampleOrInbox
      ? {
          uri: rowUri,
          localSource: rowUri ? null : theirBundled,
          // Live inbox without uri/bundled still fetches by id.
          ownPhotoId:
            !rowUri && !theirBundled && inboxDecision ? row.id : undefined,
          quiet: true as const,
          accessibilityLabel: inboxDecision ? "Their moment" : "Sample photo",
        }
      : opts.holdBlur
        ? {
            ...matchCandidateBlurHoldSide(row),
            quiet: true as const,
            accessibilityLabel: "Their photo",
          }
        : {
            ...matchCandidatePhotoSide(row),
            quiet: true as const,
            accessibilityLabel: "Their photo",
          };
    if (opts.holdBlur) {
      // Pass hold: public deck-preview or data:inline only — never refetch authed
      // HD for a card we already passed (401 leaves a black quiet layer).
      const holdNeedsPreviewLayer = Boolean(
        base.inlinePreviewUri && !base.uri && !("localSource" in base && base.localSource),
      );
      return {
        ...base,
        blurRadius: MATCH_PASS_BLUR_RADIUS,
        blurIn: false,
        blurPreview: holdNeedsPreviewLayer,
        previewCrossfadeMs: MATCH_PREVIEW_CROSSFADE_MS,
      };
    }
    const blurResolve = {
      blurInHoldMs: MATCH_CANDIDATE_RESOLVE_MS,
      previewCrossfadeMs: MATCH_PREVIEW_CROSSFADE_MS,
    };
    if (opts.incoming) {
      // Pass morph: deck-preview immediately (no opacity-0 gap), then HD crossfade.
      return {
        ...base,
        blurIn: true,
        blurPreview: true,
        ...blurResolve,
        onSoftReady: onIncomingSoftReady,
      };
    }
    return {
      ...base,
      blurIn: true,
      blurPreview: true,
      ...blurResolve,
    };
  };

  // Pass hold: show blurred current until a *new* candidate is soft-ready, then morph.
  const holdingSame =
    passOutgoing != null && (!candidate || candidate.id === passOutgoing.id);
  const paintBottomPlaceholder = shouldPaintMatchBottomPlaceholder({
    inboxDecision,
    candidate,
    deckLoading: load === "loading",
    deckEmpty: deck.length === 0,
    passOutgoing,
    load,
  });
  const bottomPhoto = holdingSame
    ? bottomSideFor(passOutgoing, { holdBlur: true })
    : candidate
      ? bottomSideFor(candidate, { incoming: passOutgoing != null })
      : passOutgoing
        ? bottomSideFor(passOutgoing, { holdBlur: true })
        : paintBottomPlaceholder
          ? {
              ...matchAwaitingDeckBottomSide({
                myUri,
                myBundled,
                myPhotoId: myPhotoId || "",
              }),
              previewCrossfadeMs: MATCH_PREVIEW_CROSSFADE_MS,
            }
          : {
              uri: null,
              quiet: true,
              canvas: "dark" as const,
              accessibilityLabel: "No photo to match",
            };
  const bottomOutgoingPhoto =
    passOutgoing && !holdingSame && candidate && candidate.id !== passOutgoing.id
      ? bottomSideFor(passOutgoing, { holdBlur: true })
      : null;

  // If the next photo never soft-reveals, drop the hold so Match is not stuck.
  useEffect(() => {
    if (!passOutgoing || !candidate || candidate.id === passOutgoing.id) return;
    const timer = setTimeout(() => finishPassMorph({ revealActions: true }), 8_000);
    return () => clearTimeout(timer);
  }, [passOutgoing, candidate, finishPassMorph]);

  // Hard failure only — empty deck keeps passOutgoing blur under the empty scrim.
  useEffect(() => {
    if (!passOutgoing) return;
    if (load === "error") finishPassMorph({ revealActions: true });
  }, [passOutgoing, load, finishPassMorph]);
  if (!ripple && !inboxDecision && load !== "loading") {
    return (
      <View style={[styles.root, { paddingTop: insets.top + space.md }]}>
        <Txt center tone="secondary" style={styles.missing}>
          That Ripple isn&apos;t on this device any more.
        </Txt>
        <Pressable
          onPress={() => {
            clearDraft();
            // Prefer Ripple after a just-sent upload — never dump to Home.
            router.replace(preferRippleOverHome ? "/ripple" : "/home");
          }}
          style={styles.missingBtn}
        >
          <Txt tone="moon">
            {preferRippleOverHome ? "Back to Ripple" : "Back home"}
          </Txt>
        </Pressable>
      </View>
    );
  }

  // Full-bleed pair: photos fill the root edge-to-edge; SoftIconDisc chrome floats over.
  const actionPadBottom = Math.max(insets.bottom, space.md) + space.sm;

  // Accept → Wave replace is in flight; hide Match chrome so it cannot stack under Wave.
  if (offerId && isInboxAcceptInFlight(offerId)) {
    return <View style={[styles.root, styles.inboxAcceptExit]} />;
  }

  return (
    <View
      style={styles.root}
      onLayout={(event) => {
        const { width: w, height: h } = event.nativeEvent.layout;
        if (w < 1 || h < 1) return;
        setBleedSize((prev) => (prev.width === w && prev.height === h ? prev : { width: w, height: h }));
      }}
    >
      <StatusBar style="light" />
      <View style={styles.bleed} pointerEvents="none">
          <WaveJoin
          key={offerId ? `inbox-top:${offerId}:${myPhotoId}` : `match-top:${myPhotoId}`}
          width={width}
          height={height}
          canvasColor={MATCH_CHROME}
          top={{
            uri: myUri,
            localSource: myUri ? null : myBundled,
            // Only fetch over the network when nothing local/bundled is available.
            // Withhold: no ownPhotoId either — neutral placeholder, never last camera.
            ownPhotoId:
              offerId && inboxTop?.withhold
                ? undefined
                : myUri || myBundled
                  ? undefined
                  : myPhotoId || undefined,
            recyclingKey: offerId
              ? `inbox-mine:${offerId}:${myPhotoId || "pending"}`
              : myPhotoId
                ? `match-mine:${myPhotoId}`
                : myUri,
            quiet: true,
            canvas: "dark",
            holdUntilLoad: Boolean(offerId),
            // Ripples received: blurred deck-preview + overlap clock on your photo.
            blurIn: Boolean(offerId),
            blurPreview: Boolean(offerId),
            priority: "high",
            accessibilityLabel: "Your photo",
          }}
          bottom={{
            ...bottomPhoto,
            quiet: true,
            canvas: "dark",
            // No holdUntilLoad on bottom — blurIn + Photo reveal safety (onLoadEnd /
            // 1.5s timeout). Dark canvas keeps the white-screen fix.
            priority: "high",
            recyclingKey:
              ("ownPhotoId" in bottomPhoto && bottomPhoto.ownPhotoId) ||
              ("uri" in bottomPhoto && bottomPhoto.uri) ||
              ("localSource" in bottomPhoto && bottomPhoto.localSource
                ? `local:${String(bottomPhoto.localSource)}`
                : null) ||
              null,
          }}
          bottomOutgoing={
            bottomOutgoingPhoto
              ? {
                  ...bottomOutgoingPhoto,
                  quiet: true,
                  canvas: "dark",
                  recyclingKey:
                    ("ownPhotoId" in bottomOutgoingPhoto && bottomOutgoingPhoto.ownPhotoId) ||
                    ("uri" in bottomOutgoingPhoto && bottomOutgoingPhoto.uri) ||
                    null,
                }
              : null
          }
          bottomOutgoingOpacity={passOutgoingOpacity}
        />
      </View>

      {candidate && load === "ready" && !rippleConfirmOn ? (
        <Pressable
          onPress={onCandidatePhotoPress}
          accessibilityRole="button"
          accessibilityLabel="Their photo"
          accessibilityHint="Shows or hides Report this photo"
          style={[styles.candidateTap, { top: height / 2 }]}
        />
      ) : null}

      <LinearGradient
        pointerEvents="none"
        colors={["rgba(25, 34, 36, 0)", "rgba(25, 34, 36, 0.32)"]}
        locations={[0.35, 1]}
        style={styles.bottomWash}
      />

      {empty || load === "error" ? (
        <View
          style={[
            styles.emptyWrap,
            {
              // Lower half only: seam mid → above the action / Done row.
              top: height / 2,
              bottom:
                ACTION_SIZE + Math.max(insets.bottom, space.md) + space.sm + space.md,
            },
          ]}
          pointerEvents="box-none"
        >
          <Scrim kind="light" style={styles.emptyScrim}>
            {load === "error" && problem ? (
              <>
                <Txt center style={styles.emptyText}>
                  {problem}
                </Txt>
                <Button
                  kind="soft"
                  label="Retry"
                  onPress={retryDeck}
                  style={styles.emptyDone}
                />
              </>
            ) : (
              <>
                <Txt center style={styles.emptyText}>
                  {EMPTY_COPY}
                </Txt>
                {empty ? (
                  <Button
                    kind="soft"
                    label={preferRippleOverHome ? "Done" : "Back home"}
                    onPress={() => void close()}
                    style={styles.emptyDone}
                  />
                ) : null}
              </>
            )}
          </Scrim>
        </View>
      ) : null}

      {problem && load === "ready" ? (
        <View style={[styles.toast, { top: insets.top + space.xl }]} pointerEvents="none">
          <Scrim kind="light">
            <Txt center variant="quiet">
              {problem}
            </Txt>
          </Scrim>
        </View>
      ) : null}

      {reportNote && load === "ready" ? (
        <View style={[styles.toast, { top: insets.top + space.xl }]} pointerEvents="none">
          <Scrim kind="light">
            <Txt center variant="quiet">
              {reportNote}
            </Txt>
          </Scrim>
        </View>
      ) : null}

      <View
        style={[styles.chrome, { paddingTop: insets.top + space.sm }]}
        pointerEvents="box-none"
      >
        <Pressable
          onPress={() => void close()}
          hitSlop={layout.hitSlop}
          accessibilityRole="button"
          accessibilityLabel="Close"
        >
          <SoftIconDisc size={CLOSE_SIZE}>
            <Icon name="close" color={colors.slate} />
          </SoftIconDisc>
        </Pressable>
      </View>

      {showReportReveal ? (
        <View
          pointerEvents="box-none"
          style={[
            styles.reportReveal,
            { bottom: ACTION_SIZE + 28 + actionPadBottom + space.md },
          ]}
        >
          <Scrim kind="light" style={styles.reportScrim}>
            <Button
              kind="quiet"
              tone="ember"
              label={reportDone ? MATCH_REPORT_DONE_LABEL : MATCH_REPORT_LABEL}
              onPress={() => void onReportCandidate()}
              busy={reporting}
              disabled={reportDone}
            />
          </Scrim>
        </View>
      ) : null}

      {showActions ? (
        <Animated.View
          style={[
            styles.actions,
            {
              paddingBottom: actionPadBottom,
              transform: [{ scale: bottomPulse }],
            },
          ]}
          pointerEvents="box-none"
        >
          <Pressable
            onPress={() => void onPass()}
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel={MATCH_PASS_LABEL}
            accessibilityState={{ disabled: busy }}
            style={({ pressed }) => [styles.actionHit, pressed && styles.actionPressed]}
          >
            <View style={styles.actionStack}>
              <SoftIconDisc size={ACTION_SIZE}>
                <Icon name="close" size={28} color={colors.slate} />
              </SoftIconDisc>
              <Txt
                variant="caption"
                tone="white"
                center
                overPhoto
                numberOfLines={1}
                maxFontSizeMultiplier={1.15}
                style={styles.actionLabel}
              >
                {MATCH_PASS_LABEL}
              </Txt>
            </View>
          </Pressable>

          {candidate ? (
            <PhotoMetaChip
              compact
              emotion={candidate.emotion}
              topic={candidate.theme}
            />
          ) : (
            <View style={styles.metaSpacer} />
          )}

          <Pressable
            onPress={() => void onMatch()}
            disabled={busy}
            accessibilityRole="button"
            // Keep labels distinct from tab bar "Ripple" / "Waves" so a11y
            // and automation never activate the wrong control.
            accessibilityLabel={
              stage === "wave" || inboxDecision ? "Offer a Wave" : "Offer a Ripple"
            }
            accessibilityHint={
              inboxDecision
                ? "Matches back to form a Wave"
                : "Offers a match on this photo. Any tap advances the bottom photo."
            }
            accessibilityState={{ disabled: busy }}
            style={({ pressed }) => [styles.actionHit, pressed && styles.actionPressed]}
          >
            <View style={styles.actionStack}>
              {/* Soft circular disc only — no Frost / elevation hexagon behind. */}
              <SoftIconDisc size={ACTION_SIZE}>
                {stage === "wave" || inboxDecision ? (
                  <WaveMark width={44} />
                ) : (
                  <RippleMark size={MATCH_RIPPLE_MARK_SIZE} color={MATCH_RIPPLE_INK} />
                )}
              </SoftIconDisc>
              <Txt
                variant="caption"
                tone="white"
                center
                overPhoto
                numberOfLines={1}
                maxFontSizeMultiplier={1.15}
                style={styles.actionLabel}
              >
                {stage === "wave" || inboxDecision ? MATCH_WAVE_LABEL : MATCH_RIPPLE_LABEL}
              </Txt>
            </View>
          </Pressable>
        </Animated.View>
      ) : null}

      {rippleConfirmOn ? (
        <View style={styles.rippleConfirm} pointerEvents="auto">
          <Screen scene={sceneFor.home} style={styles.rippleConfirmScreen}>
            <RippleSentSplash onHome={onRippleConfirmHome} />
          </Screen>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // Black fill so any residual system-bar strip isn't baby-blue / white.
  root: { flex: 1, backgroundColor: MATCH_CHROME },
  rippleConfirm: {
    ...StyleSheet.absoluteFill,
    zIndex: 40,
    elevation: 40,
  },
  rippleConfirmScreen: { flex: 1 },
  inboxAcceptExit: {
    backgroundColor: MATCH_CHROME,
  },
  topicBanner: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    zIndex: 5,
  },
  bleed: {
    ...StyleSheet.absoluteFill,
  },
  bottomWash: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: 200,
    zIndex: 2,
  },
  chrome: {
    position: "absolute",
    left: space.md,
    right: space.md,
    top: 0,
    zIndex: 4,
  },
  emptyWrap: {
    position: "absolute",
    left: 0,
    right: 0,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: space.lg,
    zIndex: 3,
  },
  emptyScrim: {
    maxWidth: layout.maxContentWidth,
    width: "100%",
    paddingHorizontal: space.lg,
    paddingVertical: space.lg,
  },
  emptyText: { color: colors.textPrimary },
  emptyHint: { marginTop: space.md },
  toast: {
    position: "absolute",
    left: space.lg,
    right: space.lg,
    zIndex: 5,
    alignItems: "center",
  },
  actions: {
    position: "absolute",
    left: space.xl,
    right: space.xl,
    bottom: 0,
    zIndex: 4,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  actionStack: { alignItems: "center" },
  actionLabel: { marginTop: 4, fontSize: 11, lineHeight: 13 },
  actionHit: { borderRadius: ACTION_SIZE / 2 },
  actionPressed: { opacity: 0.85, transform: [{ scale: 0.94 }] },
  emptyDone: { marginTop: space.lg, alignSelf: "stretch" },
  metaSpacer: { flex: 1, minWidth: 0 },
  missing: { marginHorizontal: space.lg, marginTop: space.xxl },
  missingBtn: { alignSelf: "center", marginTop: space.lg, padding: space.md },
  candidateTap: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 3,
  },
  reportReveal: {
    position: "absolute",
    left: 0,
    right: 0,
    zIndex: 5,
    alignItems: "center",
  },
  reportScrim: {
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
  },
});
