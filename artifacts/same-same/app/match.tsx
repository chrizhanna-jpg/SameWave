import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as SystemUI from "expo-system-ui";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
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
import { PhotoMetaChip } from "@/components/PhotoMetaChip";
import { Scrim } from "@/components/Scrim";
import { TodaysTopicHeading } from "@/components/TodaysTopicHeading";
import { Txt } from "@/components/Txt";
import { WaveJoin } from "@/components/WaveJoin";
import { WaveMark } from "@/components/WaveMark";
import { errorKind } from "@/backend/types";
import { parseMatchStage } from "@/core/matchAdvance";
import {
  MATCH_PASS_BLUR_RADIUS,
  MATCH_PASS_FINDING_AFTER_MS,
  MATCH_PASS_FINDING_COPY,
  MATCH_PASS_MORPH_MS,
} from "@/core/matchPassTransition";
import { deckPreviewUrlFromDisplay } from "@/core/photoBlurPreview";
import { prefetchMatchCandidateImages } from "@/core/matchCandidatePrefetch";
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
import type { OfferResult } from "@/backend/types";
import type { Candidate } from "@/core/types";
import { startAnimatedWithSettle } from "@/core/animationSettle";
import {
  isInboxDecisionRoute,
  resolveStickyInboxOffer,
  shouldSkipMatchCandidateFetch,
  waveIdAfterInboxAccept,
  type InboxOfferSnapshot,
} from "@/core/inboxDecisionSession";
import { resolveInboxTopPhoto } from "@/core/inboxTopPhoto";
import { shouldPlayRippleReceiveCue } from "@/core/receiverCeremonyAudio";
import { pinMineUriForRemember } from "@/core/waveMineUri";
import { traceWavePhoto } from "@/core/wavePhotoTrace";
import { findWaveByPhotos } from "@/core/waves";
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
    markPostSendRippleOffered,
    postSendRippleOffered,
    postSendWaiting,
    sentThisSession,
    travelling,
    respondToOffer,
    rememberWave,
    countryCode,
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
    ? (inboxOffer?.myPhotoId ?? (typeof photoId === "string" ? photoId : "") ?? "")
    : (inboxOffer?.myPhotoId ?? ripple?.photoId ?? photoId);

  const [deck, setDeck] = useState<Candidate[]>([]);
  const [index, setIndex] = useState(0);
  const [load, setLoad] = useState<LoadState>("loading");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  /** Pass (X): keep this bottom photo blurred until the next one morphs in. */
  const [passOutgoing, setPassOutgoing] = useState<Candidate | null>(null);
  const [passFinding, setPassFinding] = useState(false);
  const seenRef = useRef<string[]>([]);
  const finishedRef = useRef(false);
  const loadGen = useRef(0);
  const bottomPulse = useRef(new Animated.Value(1)).current;
  const passOutgoingOpacity = useRef(new Animated.Value(1)).current;
  const passMorphing = useRef(false);
  const passFindingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const pulseBottom = useCallback(() => {
    bottomPulse.setValue(0.92);
    Animated.timing(bottomPulse, {
      toValue: 1,
      duration: motion.fadeQuick,
      useNativeDriver: NATIVE_DRIVER,
    }).start();
  }, [bottomPulse]);

  const clearPassFindingTimer = useCallback(() => {
    if (passFindingTimer.current) {
      clearTimeout(passFindingTimer.current);
      passFindingTimer.current = null;
    }
  }, []);

  const beginPassHold = useCallback(
    (current: Candidate) => {
      passMorphing.current = false;
      passOutgoingOpacity.setValue(1);
      setPassOutgoing(current);
      setPassFinding(false);
      clearPassFindingTimer();
      passFindingTimer.current = setTimeout(() => {
        setPassFinding(true);
        passFindingTimer.current = null;
      }, MATCH_PASS_FINDING_AFTER_MS);
    },
    [clearPassFindingTimer, passOutgoingOpacity],
  );

  const finishPassMorph = useCallback(() => {
    clearPassFindingTimer();
    setPassFinding(false);
    setPassOutgoing(null);
    passMorphing.current = false;
    passOutgoingOpacity.setValue(1);
  }, [clearPassFindingTimer, passOutgoingOpacity]);

  const onIncomingSoftReady = useCallback(() => {
    if (!passOutgoing || passMorphing.current) return;
    passMorphing.current = true;
    clearPassFindingTimer();
    setPassFinding(false);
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
  }, [clearPassFindingTimer, finishPassMorph, passOutgoing, passOutgoingOpacity]);

  useEffect(() => {
    return () => clearPassFindingTimer();
  }, [clearPassFindingTimer]);

  const ownIds = useMemo(() => ripples.map((r) => r.photoId), [ripples]);
  const offeredIds = ripple?.reach.offeredIds;
  const excludeBase = useMemo(
    () => [
      ...ownIds,
      ...(offeredIds ?? []),
      ...waves.flatMap((w) => [w.mine.photoId, w.theirs.photoId]),
    ],
    [ownIds, offeredIds, waves],
  );

  /** Pin their moment as the only candidate when deciding a Ripple received. */
  useEffect(() => {
    if (!inboxOffer) return;
    const theirSource = inboxOfferTheirThumbSource(inboxOffer);
    let theirUri =
      inboxOffer.theirUri ??
      (theirSource && typeof theirSource === "object" && "uri" in theirSource
        ? (theirSource.uri as string)
        : null);
    // Preview web shots: catalog URI can be empty before Metro resolves.
    if (
      !theirUri &&
      isPreviewOfferId(inboxOffer.id) &&
      typeof window !== "undefined"
    ) {
      theirUri = new URL(
        "/assets/assets/test-photos/02-coffee-hands.jpg",
        window.location.origin,
      ).href;
    }
    const pinned: Candidate = {
      id: inboxOffer.theirPhotoId,
      score: 1,
      uri: theirUri ?? "",
      createdAt: inboxOffer.createdAt,
      theme: inboxOffer.theirTopic ?? null,
      emotion: inboxOffer.theirEmotion ?? null,
      wavedAtYou: true,
    };
    setDeck([pinned]);
    setIndex(0);
    setLoad("ready");
  }, [inboxOffer]);

  const loadDeck = useCallback(async () => {
    // Make-a-wave / Offer-a-Wave route: never fetch the capture→Match deck —
    // even after accept drops the offer (sticky session / finished).
    if (
      shouldSkipMatchCandidateFetch({
        offerId,
        finished: finishedRef.current,
      })
    ) {
      return;
    }
    if (!samplesReady || useSamples === null) return;
    if (!myPhotoId || !ripple) {
      setLoad("empty");
      setDeck([]);
      return;
    }
    const gen = ++loadGen.current;
    setLoad("loading");
    setProblem(null);
    const samplesOn = useSamples;
    try {
      // Same Daily topic as Home / Compose (moderator override or UTC).
      await fetchDailyTopicOverride();
      const emotion = ripple.emotion ?? null;
      const musicGenre = ripple.vibe ?? null;
      const rawTopic = ripple.topic ?? ripple.theme ?? null;
      const topic = isTopicSuggestion(rawTopic) ? null : rawTopic;
      const matching = await fetchMatchingConfig();
      const looked: string[] = [];
      let ranked: Candidate[] = [];
      for (let page = 0; page < MATCH.maxPages && ranked.length === 0; page++) {
        const pageRows = await backend.findCandidates({
          theme: topic ?? "",
          tags: ripple.tags,
          subjects: ripple.subjects,
          emotion,
          musicGenre,
          voterPhotoId: myPhotoId || null,
          limit: MATCH.pageSize,
          excludeIds: [...excludeBase, ...seenRef.current, ...looked].slice(-200),
        });
        ranked = rankMatchCandidates(pageRows, { emotion, topic }, {
          excludeIds: [...excludeBase, ...seenRef.current],
          ownPhotoIds: ownIds,
          countryCode,
          matching,
        });
        if (pageRows.length < MATCH.pageSize) break;
        looked.push(...pageRows.map((c) => c.id));
      }
      if (gen !== loadGen.current) return;
      const preferTopic = topic ?? ripple.theme ?? null;
      const lastSeen = seenRef.current[seenRef.current.length - 1] ?? null;
      const withSamples = withOptionalTestPhotos(ranked, {
        useSamplePhotos: samplesOn,
        excludeIds: [...excludeBase, ...seenRef.current],
        preferTopic,
        avoidPhotoId: lastSeen,
      });
      setDeck(withSamples);
      setIndex(0);
      setLoad(withSamples.length === 0 ? "empty" : "ready");
    } catch (error) {
      if (gen !== loadGen.current) return;
      // Even when the API fails, sample fixtures can still fill the deck.
      const preferTopic = ripple.topic ?? ripple.theme ?? null;
      const lastSeen = seenRef.current[seenRef.current.length - 1] ?? null;
      const samplesOnly = withOptionalTestPhotos([], {
        useSamplePhotos: samplesOn,
        excludeIds: [...excludeBase, ...seenRef.current],
        preferTopic,
        avoidPhotoId: lastSeen,
      });
      if (samplesOnly.length > 0) {
        setDeck(samplesOnly);
        setIndex(0);
        setLoad("ready");
        return;
      }
      setLoad("error");
      setProblem(
        errorKind(error) === "unreachable"
          ? "Can't reach SameWave right now. Try again in a moment."
          : "Couldn't load photos to match. Please try again.",
      );
    }
  }, [backend, countryCode, excludeBase, offerId, myPhotoId, ownIds, ripple, samplesReady, useSamples]);

  useEffect(() => {
    void loadDeck();
  }, [loadDeck]);

  // If the screen unmounts (close, Wave ceremony, or app background kill path),
  // count the first look so background reach can continue later.
  useEffect(() => {
    return () => {
      if (!finishedRef.current && myPhotoId) {
        finishedRef.current = true;
        finishMatchLook(myPhotoId, seenRef.current);
      }
    };
  }, [finishMatchLook, myPhotoId]);

  const close = useCallback(async () => {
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
            finishPassMorph();
            return;
          }
          setDeck(more);
          setIndex(0);
          setLoad("ready");
          // Recycled lead matched the outgoing id — release hold or Match spins.
          if (more[0]?.id === fromId) finishPassMorph();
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

    if (!isSample(current.id)) {
      try {
        await backend.pass(current.id, myPhotoId || undefined);
      } catch {
        // Still move on — local exclude keeps it out of this session.
      }
    }
    setBusy(false);
    advance(current.id);
  };

  const onMatch = async () => {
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
      const theirPhotoId = inboxOffer?.theirPhotoId ?? current.id;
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
      const previewWaveId = isPreviewOfferId(offerId)
        ? previewWaveIdForOffer(offerId)
        : isDemoOfferId(offerId)
          ? demoWaveIdForOffer(offerId)
          : null;
      // Optimistic accept uses offerId as Wave id; prefer that over waiting on
      // sync so Match never sits on the empty deck after Offer a Wave.
      let formed = findWaveByPhotos(waves, myPhotoId, theirPhotoId);
      if (!previewWaveId) {
        try {
          await syncNow({ force: true });
          const fresh = await backend.listWaves();
          formed = findWaveByPhotos(fresh, myPhotoId, theirPhotoId) ?? formed;
        } catch {
          // Offer already accepted; optimistic Wave / Waves tab will catch up.
        }
        if (formed) {
          // Pin the mutual Wave before any later stale listWaves can drop it.
          // pinMineUriForRemember rejects a Match-top uri owned by another Ripple.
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
                theirPhotoId &&
                formed.theirs.photoId === theirPhotoId &&
                current.uri
                  ? current.uri
                  : formed.theirs.uri,
            },
          });
        }
      }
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
      return;
    }

    // Sample fixtures: no server offer (won't land in Waves caught), but Offer
    // still counts as a Ripple send for the Ripple-tab rings confirmation.
    if (isSample(current.id)) {
      markPostSendRippleOffered();
      seenRef.current = [...new Set([...seenRef.current, current.id])];
      recordMatchSeen(myPhotoId, [current.id]);
      finishedRef.current = true;
      finishMatchLook(myPhotoId, seenRef.current);
      setBusy(false);
      router.replace("/ripple");
      return;
    }

    let result: OfferResult = "waiting";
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
    // Offer = send a Ripple — leave Match for Ripple-tab "Your Ripple is out there".
    markPostSendRippleOffered();
    seenRef.current = [...new Set([...seenRef.current, current.id])];
    recordMatchSeen(myPhotoId, [current.id]);
    finishedRef.current = true;
    finishMatchLook(myPhotoId, seenRef.current);

    if (typeof result === "object" && result.kind === "incoming_ripple") {
      const theirPhotoId = current.id;
      const incomingEchoId = result.echoId;
      setBusy(false);
      Alert.alert("They already rippled this pair", "Wave back?", [
        {
          text: "Not now",
          style: "cancel",
          onPress: () => router.replace("/ripple"),
        },
        {
          text: "Wave back",
          onPress: () => {
            void (async () => {
              setBusy(true);
              void playWaveSwoosh();
              try {
                await respondToOffer(incomingEchoId, "same");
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
              let formed = findWaveByPhotos(waves, myPhotoId, theirPhotoId);
              try {
                await syncNow({ force: true });
                const fresh = await backend.listWaves();
                formed = findWaveByPhotos(fresh, myPhotoId, theirPhotoId) ?? formed;
              } catch {
                // Offer already accepted; Waves tab catches up on next sync.
              }
              if (formed) {
                const pinnedMine = pinMineUriForRemember(
                  formed.mine.photoId,
                  myPhotoId && formed.mine.photoId === myPhotoId ? myUri : null,
                  formed.mine.uri,
                  ripples,
                );
                rememberWave({
                  ...formed,
                  mine: { ...formed.mine, uri: pinnedMine },
                  theirs: {
                    ...formed.theirs,
                    uri:
                      theirPhotoId && formed.theirs.photoId === theirPhotoId && current.uri
                        ? current.uri
                        : formed.theirs.uri,
                  },
                });
              }
              setBusy(false);
              router.replace({
                pathname: "/wave/[id]",
                params: { id: formed?.id ?? incomingEchoId, from: "" },
              });
            })();
          },
        },
      ]);
      return;
    }

    if (result === "wave") {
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
    router.replace("/ripple");
  };

  const candidate = load === "ready" ? deck[index] ?? null : null;
  const empty = load === "empty" || (load === "ready" && !candidate);
  // Hide match/skip when there's nothing to act on — dead buttons confuse people.
  const showActions = load === "ready" && !empty && !passOutgoing;
  // Prefer on-device photo first — Ripples received top must not flash black.
  const myThumb = inboxOffer ? inboxOfferMyThumbSource(inboxOffer) : null;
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
            offer: inboxOffer,
            routePhotoId: typeof photoId === "string" ? photoId : null,
            ripples,
            thumbUri: myThumbUri,
          })
        : null,
    [offerId, inboxOffer, photoId, ripples, myThumbUri],
  );

  const myUri = offerId
    ? (inboxTop?.withhold ? null : (inboxTop?.uri ?? null))
    : (ripples.find((r) => r.photoId === myPhotoId)?.localUri ??
      ripple?.localUri ??
      inboxOffer?.myUri ??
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
    if (!offerId || !inboxOffer) return;
    const their = inboxOfferTheirThumbSource(inboxOffer);
    const theirUri =
      inboxOffer.theirUri ??
      (their && typeof their === "object" && "uri" in their ? String(their.uri) : null);
    if (myUri && /^(https?:|data:)/i.test(myUri)) void Image.prefetch(myUri);
    if (theirUri && /^(https?:|data:)/i.test(theirUri)) void Image.prefetch(theirUri);
    if (!myUri && myPhotoId) {
      void backend.photoSource(myPhotoId).then((src) => {
        if (src.uri) void Image.prefetch(src.uri);
      });
    }
    if (!theirUri && inboxOffer.theirPhotoId) {
      void backend.photoSource(inboxOffer.theirPhotoId).then((src) => {
        if (src.uri) void Image.prefetch(src.uri);
      });
    }
  }, [offerId, inboxOffer, myUri, myPhotoId, backend]);

  // Warm deck-preview + HD for the next one or two bottom candidates while you decide.
  useEffect(() => {
    if (load !== "ready" || deck.length === 0) return;
    prefetchMatchCandidateImages({
      backend,
      deck,
      startIndex: index + 1,
      count: 2,
      prefetch: (url) => {
        if (/^(https?:|data:)/i.test(url)) void Image.prefetch(url);
      },
      previewUrl: deckPreviewUrlFromDisplay,
    });
  }, [backend, deck, index, load]);

  const bottomSideFor = (row: Candidate, opts: { holdBlur?: boolean; incoming?: boolean }) => {
    const sampleRow = isSample(row.id);
    const sampleOrInbox = sampleRow || inboxDecision;
    // Bundled JPEG for sample/inbox their side — mirror top `myBundled` when no uri.
    const theirBundled = inboxDecision && inboxOffer
      ? asBundledImageSource(inboxOfferTheirThumbSource(inboxOffer))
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
      : {
          uri: null as string | null,
          ownPhotoId: row.id,
          quiet: true as const,
          accessibilityLabel: "Their photo",
        };
    if (opts.holdBlur) {
      // Pass hold: static blur of the current photo. No preview, no overlap clock.
      return { ...base, blurRadius: MATCH_PASS_BLUR_RADIUS, blurIn: false, blurPreview: false };
    }
    if (opts.incoming) {
      // Pass morph: deck-preview immediately (no opacity-0 gap), then HD crossfade.
      return {
        ...base,
        blurIn: true,
        blurPreview: true,
        onSoftReady: onIncomingSoftReady,
      };
    }
    return { ...base, blurIn: true, blurPreview: true };
  };

  // Pass hold: show blurred current until a *new* candidate is soft-ready, then morph.
  const holdingSame =
    passOutgoing != null && (!candidate || candidate.id === passOutgoing.id);
  const bottomPhoto = holdingSame
    ? bottomSideFor(passOutgoing, { holdBlur: true })
    : candidate
      ? bottomSideFor(candidate, { incoming: passOutgoing != null })
      : passOutgoing
        ? bottomSideFor(passOutgoing, { holdBlur: true })
        : {
            uri: null,
            quiet: true,
            accessibilityLabel: "No photo to match",
          };
  const bottomOutgoingPhoto =
    passOutgoing && !holdingSame && candidate && candidate.id !== passOutgoing.id
      ? bottomSideFor(passOutgoing, { holdBlur: true })
      : null;

  // If the next photo never soft-reveals, drop the hold so Match is not stuck.
  useEffect(() => {
    if (!passOutgoing || !candidate || candidate.id === passOutgoing.id) return;
    const timer = setTimeout(() => finishPassMorph(), 8_000);
    return () => clearTimeout(timer);
  }, [passOutgoing, candidate, finishPassMorph]);

  // Empty / error after Pass must clear “Finding another moment…” — holdingSame
  // with a null candidate never fires the soft-ready path above.
  useEffect(() => {
    if (!passOutgoing) return;
    if (load === "empty" || load === "error") finishPassMorph();
  }, [passOutgoing, load, finishPassMorph]);
  if (!ripple && !inboxDecision && load !== "loading") {
    return (
      <View style={[styles.root, { paddingTop: insets.top + space.md }]}>
        <TodaysTopicHeading overDark />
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
      <TodaysTopicHeading
        overDark
        insetTop
        style={styles.topicBanner}
      />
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

      {passFinding && passOutgoing ? (
        <View
          style={[
            styles.findingWrap,
            {
              top: height / 2 + space.lg,
            },
          ]}
          pointerEvents="none"
          accessibilityLabel={MATCH_PASS_FINDING_COPY}
        >
          <Txt center tone="secondary" style={styles.findingCopy}>
            {MATCH_PASS_FINDING_COPY}
          </Txt>
        </View>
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
              <Txt center style={styles.emptyText}>
                {problem}
              </Txt>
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
            accessibilityLabel="Pass"
            accessibilityState={{ disabled: busy }}
            style={({ pressed }) => [styles.actionHit, pressed && styles.actionPressed]}
          >
            <SoftIconDisc size={ACTION_SIZE}>
              <Icon name="close" size={28} color={colors.slate} />
            </SoftIconDisc>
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
            {/* Soft circular disc only — no Frost / elevation hexagon behind. */}
            <SoftIconDisc size={ACTION_SIZE}>
              {stage === "wave" || inboxDecision ? (
                <WaveMark width={44} />
              ) : (
                <RippleMark size={MATCH_RIPPLE_MARK_SIZE} color={MATCH_RIPPLE_INK} />
              )}
            </SoftIconDisc>
          </Pressable>
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // Black fill so any residual system-bar strip isn't baby-blue / white.
  root: { flex: 1, backgroundColor: MATCH_CHROME },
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
  findingWrap: {
    position: "absolute",
    left: space.lg,
    right: space.lg,
    zIndex: 4,
    alignItems: "center",
  },
  findingCopy: {
    color: colors.moon,
    textShadowColor: "rgba(25, 34, 36, 0.55)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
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
  actionHit: { borderRadius: ACTION_SIZE / 2 },
  actionPressed: { opacity: 0.85, transform: [{ scale: 0.94 }] },
  emptyDone: { marginTop: space.lg, alignSelf: "stretch" },
  metaSpacer: { flex: 1, minWidth: 0 },
  missing: { marginHorizontal: space.lg, marginTop: space.xxl },
  missingBtn: { alignSelf: "center", marginTop: space.lg, padding: space.md },
});
