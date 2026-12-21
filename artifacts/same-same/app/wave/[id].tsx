import * as Haptics from "expo-haptics";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Animated,
  Easing,
  PanResponder,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/Button";
import { DiscoverShareCard } from "@/components/DiscoverShareCard";
import { Frost, SoftIconDisc } from "@/components/Frost";
import { Icon } from "@/components/Icon";
import { InviteFriendPrompt } from "@/components/InviteFriendPrompt";
import { RippleRings } from "@/components/RippleRings";
import { Scrim } from "@/components/Scrim";
import { Txt } from "@/components/Txt";
import { WaveCelebrationOverlay } from "@/components/WaveCelebrationOverlay";
import { WaveKinshipCelebration } from "@/components/WaveKinshipCelebration";
import { WaveKinshipDetails } from "@/components/WaveKinshipDetails";
import { WaveJoin } from "@/components/WaveJoin";
import { WavePhotoTraceOverlay } from "@/components/WavePhotoTraceOverlay";
import { WaveSplashWordmark } from "@/components/WaveSplashWordmark";
import { PhotoMetaChip } from "@/components/PhotoMetaChip";
import type { WaveDetail } from "@/backend/types";
import { describeGap } from "@/core/bonuses";
import {
  demoInboxBuildEnabled,
  demoWaveBundledThumb,
  demoWaveById,
  isDemoWaveId,
} from "@/core/demoInbox";
import { buildDiscoverShareCopy, type DiscoverShareCopy } from "@/core/discoverShare";
import {
  INVITE_FRIEND_POST_CEREMONY_DELAY_MS,
  shouldDeferInviteFriendToHome,
  shouldShowInviteFriendPrompt,
} from "@/core/inviteFriend";
import { fetchInviteUrl } from "@/core/inviteUrlClient";
import { sampleWaveDetail } from "@/core/sampleWaveDetail";
import { clipSourceFor, clipTitleFor, vibeFor } from "@/core/vibes";
import {
  ceremonyAutoplayClips,
  nextCeremonyClipIndex,
  type CeremonyClip,
} from "@/core/waveCeremonyMusic";
import {
  isWaveCeremonyMuted,
  setWaveCeremonyMuted,
  subscribeWaveCeremonyMuted,
} from "@/core/waveCeremonyMute";
import {
  KINSHIP_SPLASH_HOLD_MS,
  kinshipFactsLines,
  kinshipHapticStyle,
  waveKinship,
} from "@/core/waveKinship";
import { resolveWaveMineDisplayUri } from "@/core/waveMineUri";
import { lookupPlanetWave } from "@/core/planetWaveCatalog";
import {
  clearInboxAcceptFlight,
  findWaveForInboxRoute,
  waveOpenedFromInboxAccept,
} from "@/core/inboxAcceptFlow";
import {
  orientWaveForViewer,
  waveOpenClearsNewBadge,
} from "@/core/waves";
import { traceWavePhoto } from "@/core/wavePhotoTrace";
import { uiShotsBuildEnabled } from "@/core/uiShots";
import { waveSplashCountryPair } from "@/core/waveSplashCountry";
import { flagFor } from "@/data/countries";
import {
  shouldDeferWaveCeremony,
  startAnimatedWithSettle,
} from "@/core/animationSettle";
import {
  ceremonyVibeIdForSide,
  shouldPlayWaveCeremonyAudio,
} from "@/core/receiverCeremonyAudio";
import {
  BUILD_84_WAVE_PAIR_SHARE_MARKER,
  WAVE_PAIR_SHARE_ACCENT_FILL,
  WAVE_PAIR_SHARE_ON_ACCENT,
} from "@/core/wavePairShareChrome";
import { shareDiscoverCard } from "@/device/discoverShare";
import {
  markInviteFriendPendingHome,
  markInviteFriendPrompted,
  readInviteFriendPrompted,
} from "@/device/inviteFriendPrefs";
import { NATIVE_DRIVER, useMotionPreference } from "@/device/motion";
import {
  playClip,
  playWaveSwoosh,
  setClipMuted,
  stopClip,
  type ClipSource,
} from "@/device/sound";
import { useAppState } from "@/state/AppState";
import { colors, layout, motion, space } from "@/theme";

/** Top photograph on the ceremony is `wave.mine` (WaveJoin top slot). */
const CEREMONY_TOP_SIDE = "mine" as const;

type Phase = "pulse" | "build" | "splash" | "reveal" | "done";

/**
 * Short breath before photos (visual rings only). The branded Wave splash
 * cue is wave-swoosh.mp3 via playWaveSwoosh — same file as LaunchSplash —
 * not chime.mp3 and not wave.mp3.
 */
const PULSE_MS = 2000;
const PULSE_RINGS = 340;
/** Top-left close — same SoftIconDisc as Match. */
const CLOSE_SIZE = layout.iconButtonSize;

void BUILD_84_WAVE_PAIR_SHARE_MARKER;

/**
 * The Wave ceremony, photography first.
 *
 * The two photographs fill the whole screen, stacked edge to edge, with a
 * soft wave-shaped join between them. Labels and controls sit on small local
 * scrims and hide after a moment; a swipe up lifts the story beneath.
 */
export default function WaveScreen() {
  const router = useRouter();
  const { id, reveal, shot, from: rawFrom } = useLocalSearchParams<{
    id: string;
    reveal?: string;
    shot?: string;
    from?: string;
  }>();
  const fromTab =
    (typeof rawFrom === "string" ? rawFrom : Array.isArray(rawFrom) ? rawFrom[0] : "") ||
    "";
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const {
    waves,
    ripples,
    markWaveSeen,
    markWaveRevealed,
    shouldRevealWave,
    reportWave,
    undoWave,
    backend,
    ownedPhotoIds,
  } = useAppState();
  const [undoing, setUndoing] = useState(false);

  /** UI-shot only: hold the blue/green Wave wordmark box for screenshots. */
  const shotWaveSplash =
    uiShotsBuildEnabled() && (shot === "wave-splash" || shot === "waveSplash");
  /** UI-shot: Discover sheet open (countries live only in the sheet). */
  const shotWaveDiscover =
    uiShotsBuildEnabled() && (shot === "wave-discover" || shot === "waveDiscover");
  const isSampleWave = (waveId: string) => {
    if (process.env.EXPO_PUBLIC_TEST_PHOTOS !== "1") return false;
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { isSampleWaveId } = require("../../assets/test-photos/sampleIds") as {
      isSampleWaveId: (value: string) => boolean;
    };
    return isSampleWaveId(waveId);
  };

  const ownPhotoIds = ownedPhotoIds;

  const waveFromApp = useMemo(() => {
    const orient = (row: (typeof waves)[number] | null) =>
      row ? orientWaveForViewer(row, ownPhotoIds) : null;
    const routeId = typeof id === "string" ? id : "";
    const live = orient(findWaveForInboxRoute(waves, routeId) ?? null);
    if (live) return live;
    if (typeof id === "string" && demoInboxBuildEnabled()) {
      const demo = orient(demoWaveById(id));
      if (demo) return demo;
    }
    // Dev/preview sample fixtures — only resolve when the build flag is on.
    if (typeof id === "string" && isSampleWave(id)) {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { loadSampleWaves } = require("@/core/testPhotos") as {
        loadSampleWaves: () => typeof waves;
      };
      return orient(loadSampleWaves().find((w) => w.id === id) ?? null);
    }
    return null;
  }, [waves, id, ownPhotoIds]);

  const [planetWave, setPlanetWave] = useState<NonNullable<typeof waveFromApp> | null>(
    null,
  );
  const [planetResolve, setPlanetResolve] = useState<"idle" | "loading" | "done">("idle");

  useEffect(() => {
    if (waveFromApp) {
      setPlanetWave(null);
      setPlanetResolve("idle");
      return;
    }
    const waveId = typeof id === "string" ? id : "";
    if (!waveId) {
      setPlanetWave(null);
      setPlanetResolve("done");
      return;
    }
    const orient = (row: (typeof waves)[number] | null) =>
      row ? orientWaveForViewer(row, ownPhotoIds) : null;
    const cached = orient(lookupPlanetWave(waveId) ?? null);
    if (cached) {
      setPlanetWave(cached);
      setPlanetResolve("done");
      return;
    }
    let cancelled = false;
    setPlanetResolve("loading");
    setPlanetWave(null);
    void backend
      .getMutualWave(waveId)
      .then((row) => {
        if (cancelled) return;
        setPlanetWave(orient(row));
        setPlanetResolve("done");
      })
      .catch(() => {
        if (cancelled) return;
        setPlanetResolve("done");
      });
    return () => {
      cancelled = true;
    };
  }, [waveFromApp, id, ownPhotoIds, backend, waves]);

  const wave = waveFromApp ?? planetWave;
  const viewerInWave = Boolean(
    wave &&
      (ownPhotoIds.has(wave.mine.photoId) || ownPhotoIds.has(wave.theirs.photoId)),
  );
  const motionPref = useMotionPreference();
  const reduced = motionPref.reduced;
  // Persist across push-tap + auto-reveal so the ceremony never double-plays.
  const wantsPulse =
    !shotWaveSplash && reveal === "1" && Boolean(id) && shouldRevealWave(id ?? "");

  const [phase, setPhase] = useState<Phase>(
    shotWaveSplash || shotWaveDiscover ? "splash" : wantsPulse ? "pulse" : "build",
  );
  const [details, setDetails] = useState(shotWaveDiscover);
  const [chrome, setChrome] = useState(shotWaveDiscover);
  const [detail, setDetail] = useState<WaveDetail | null>(null);
  const [playing, setPlaying] = useState<"mine" | "theirs" | null>(null);
  const [musicMuted, setMusicMuted] = useState(() => isWaveCeremonyMuted());
  const [reporting, setReporting] = useState(false);
  const [reportDone, setReportDone] = useState(false);
  /** One-time invite prompt after ceremony — never returns to Match (#68). */
  const [inviteUrl, setInviteUrl] = useState<string | null>(null);
  const [invitePrompted, setInvitePrompted] = useState(true);
  const [inviteVisible, setInviteVisible] = useState(false);
  const [shareBusy, setShareBusy] = useState(false);
  const shareCardRef = useRef<View>(null);
  /** Post-ceremony delay armed; leave before show → defer to Home. */
  const inviteDelayArmedRef = useRef(false);
  const inviteShownRef = useRef(false);
  const invitePromptedRef = useRef(invitePrompted);
  invitePromptedRef.current = invitePrompted;

  const fade = useRef(new Animated.Value(0)).current;
  const splash = useRef(new Animated.Value(0)).current;
  const sharpen = useRef(new Animated.Value(0)).current;
  const headline = useRef(new Animated.Value(0)).current;
  const chromeOpacity = useRef(new Animated.Value(0)).current;
  const panel = useRef(new Animated.Value(0)).current;
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const chromeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seen = useRef(false);
  const ceremonyFor = useRef<string | null>(null);
  /** Feeling-song autoplay already started for this wave id this mount. */
  const songsFor = useRef<string | null>(null);
  /** Swoosh already fired for this wave id this mount (reduce-motion / splash). */
  const swooshFor = useRef<string | null>(null);
  const detailRef = useRef<WaveDetail | null>(null);
  detailRef.current = detail;
  const ripplesRef = useRef(ripples);
  ripplesRef.current = ripples;
  /** Discover sheet play/stop — stops the autoplay chain from fighting manual control. */
  const manualClipOverrideRef = useRef(false);
  const autoplayClipsRef = useRef<CeremonyClip[]>([]);
  const autoplayIndexRef = useRef(0);

  /**
   * Feeling songs / recordings on this screen (playClip). Immediate stop + unload —
   * never leave audio running after close, back, tab switch, or unmount.
   * Does not touch playWaveSwoosh / LaunchSplash.
   */
  const haltCeremonyAudio = useCallback(() => {
    manualClipOverrideRef.current = true;
    autoplayClipsRef.current = [];
    autoplayIndexRef.current = 0;
    // Allow receiver audio to restart after a reduce-motion flip cancels timers.
    songsFor.current = null;
    swooshFor.current = null;
    timers.current.forEach(clearTimeout);
    timers.current = [];
    if (chromeTimer.current) {
      clearTimeout(chromeTimer.current);
      chromeTimer.current = null;
    }
    stopClip();
    setPlaying(null);
  }, []);

  /**
   * Receiver + sender: play top then other feeling song. Uses WaveDetail when
   * ready, else the Wave card emotion so receive is not silent while detail loads.
   */
  const startCeremonyFeelingSongs = useCallback(
    (forWave: NonNullable<typeof wave>) => {
      if (songsFor.current === forWave.id) return;
      manualClipOverrideRef.current = false;
      const liveDetail =
        detailRef.current ??
        (isSampleWave(forWave.id) ? sampleWaveDetail(forWave) : null);
      const clipFor = (side: "mine" | "theirs"): ClipSource | null => {
        const recording =
          side === "mine"
            ? liveDetail?.mine.recordingUri
            : liveDetail?.theirs.recordingUri;
        if (recording) return recording;
        const vibeId = ceremonyVibeIdForSide({
          detailVibe: side === "mine" ? liveDetail?.mine.vibe : liveDetail?.theirs.vibe,
          waveEmotion: side === "mine" ? forWave.mine.emotion : forWave.theirs.emotion,
        });
        const photoId = side === "mine" ? forWave.mine.photoId : forWave.theirs.photoId;
        return clipSourceFor(vibeId, photoId);
      };
      const clips = ceremonyAutoplayClips({
        topSide: CEREMONY_TOP_SIDE,
        mine: clipFor("mine"),
        theirs: clipFor("theirs"),
      });
      if (clips.length === 0) return;
      songsFor.current = forWave.id;
      autoplayClipsRef.current = clips;
      autoplayIndexRef.current = 0;
      const playAt = (index: number) => {
        if (manualClipOverrideRef.current) return;
        const clip = clips[index];
        if (!clip) {
          setPlaying(null);
          return;
        }
        autoplayIndexRef.current = index;
        setPlaying(clip.side);
        void playClip(
          clip.source,
          () => {
            if (manualClipOverrideRef.current) {
              setPlaying(null);
              return;
            }
            const next = nextCeremonyClipIndex(clips, index);
            if (next == null) {
              setPlaying(null);
              return;
            }
            playAt(next);
          },
          {
            fadeInMs: index === 0 ? 1200 : 400,
            onError: () => {
              if (manualClipOverrideRef.current) {
                setPlaying(null);
                return;
              }
              const next = nextCeremonyClipIndex(clips, index);
              if (next == null) {
                setPlaying(null);
                return;
              }
              playAt(next);
            },
          },
        );
      };
      playAt(0);
    },
    [],
  );

  /** Any leave path (X, hardware back, blur, unmount) must kill clip playback. */
  useFocusEffect(
    useCallback(() => {
      return () => {
        haltCeremonyAudio();
      };
    }, [haltCeremonyAudio]),
  );

  useEffect(() => subscribeWaveCeremonyMuted(setMusicMuted), []);

  /** Mute / unmute pair music for this JS session; splash swoosh is untouched. */
  const toggleMusicMute = useCallback(() => {
    const next = !isWaveCeremonyMuted();
    setWaveCeremonyMuted(next);
    setMusicMuted(next);
    setClipMuted(next);
  }, []);

  /** Map → Wave → Map; Waves → Wave → Waves. Prefer history so map zoom is kept. */
  const closeToOrigin = useCallback(() => {
    haltCeremonyAudio();
    if (waveOpenedFromInboxAccept(fromTab)) {
      clearInboxAcceptFlight();
      router.replace("/(tabs)/waves");
      return;
    }
    if (typeof router.canGoBack === "function" && router.canGoBack()) {
      router.back();
      return;
    }
    if (fromTab === "map") {
      router.replace("/(tabs)/map");
      return;
    }
    router.replace("/(tabs)/waves");
  }, [fromTab, haltCeremonyAudio, router]);

  /** Time-primary splash kinship (same day → same planet is the top beat). */
  const kinship = useMemo(
    () =>
      wave
        ? waveKinship(
            { takenAt: wave.mine.takenAt, countryCode: wave.mine.countryCode },
            { takenAt: wave.theirs.takenAt, countryCode: wave.theirs.countryCode },
          )
        : null,
    [wave],
  );

  /** Discover sheet only — never overlaid on splash photos (Chris 29 Nov ~18:16). */
  const sheetCountries = useMemo(
    () =>
      wave
        ? waveSplashCountryPair({
            mineCaptureCountryCode: wave.mine.captureCountryCode,
            theirsCaptureCountryCode: wave.theirs.captureCountryCode,
          })
        : { mine: null, theirs: null },
    [wave],
  );

  /** Persistent kinship facts under Discover — You then Them, one line each. */
  const kinshipFacts = useMemo(
    () =>
      wave
        ? kinshipFactsLines({
            mineTakenAt: wave.mine.takenAt,
            theirsTakenAt: wave.theirs.takenAt,
            mineCountryLabel: sheetCountries.mine,
            theirsCountryLabel: sheetCountries.theirs,
          })
        : null,
    [wave, sheetCountries.mine, sheetCountries.theirs],
  );

  const mineRipple = useMemo(
    () => (wave ? ripples.find((r) => r.photoId === wave.mine.photoId) ?? null : null),
    [wave, ripples],
  );

  const topMineUri = useMemo(() => {
    if (!wave) return null;
    return resolveWaveMineDisplayUri(wave, ripples);
  }, [wave, ripples]);

  const topMineBundled = useMemo(
    () => (wave ? demoWaveBundledThumb(wave, "mine") : null),
    [wave],
  );
  const bottomTheirsBundled = useMemo(
    () => (wave ? demoWaveBundledThumb(wave, "theirs") : null),
    [wave],
  );

  useEffect(() => {
    if (!wave) return;
    traceWavePhoto("waveScreen.topMineUri", {
      waveId: wave.id,
      minePhotoId: wave.mine.photoId,
      uri: topMineUri,
      detail: `stored=${wave.mine.uri ?? "null"} rippleLocal=${mineRipple?.localUri ?? "null"}`,
      rejected: Boolean(
        wave.mine.uri &&
          topMineUri !== wave.mine.uri &&
          mineRipple?.localUri !== wave.mine.uri,
      ),
    });
  }, [wave, topMineUri, mineRipple?.localUri]);

  const sampleMeta = useMemo(() => {
    if (!wave || process.env.EXPO_PUBLIC_TEST_PHOTOS !== "1") return null;
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { TEST_PHOTO_META } = require("../../assets/test-photos/fixtures") as {
      TEST_PHOTO_META: readonly { id: string; theme: string; emotion: string }[];
    };
    return {
      mine: TEST_PHOTO_META.find((m) => m.id === wave.mine.photoId) ?? null,
      theirs: TEST_PHOTO_META.find((m) => m.id === wave.theirs.photoId) ?? null,
    };
  }, [wave]);

  const discoverShareCopy = useMemo<DiscoverShareCopy | null>(() => {
    if (!kinship || !wave) return null;
    return buildDiscoverShareCopy({
      kinship,
      mine: {
        countryCode: wave.mine.captureCountryCode ?? wave.mine.countryCode,
        countryLabel: sheetCountries.mine,
        topic:
          mineRipple?.topic ??
          mineRipple?.theme ??
          detail?.mine.topic ??
          sampleMeta?.mine?.theme ??
          null,
        emotion:
          mineRipple?.emotion ??
          detail?.mine.emotion ??
          sampleMeta?.mine?.emotion ??
          null,
      },
      theirs: {
        countryCode: wave.theirs.captureCountryCode ?? wave.theirs.countryCode,
        countryLabel: sheetCountries.theirs,
        topic: detail?.theirs.topic ?? sampleMeta?.theirs?.theme ?? null,
        emotion: detail?.theirs.emotion ?? sampleMeta?.theirs?.emotion ?? null,
      },
    });
  }, [kinship, wave, sheetCountries, mineRipple, detail, sampleMeta]);

  const onShareDiscover = useCallback(async () => {
    if (!discoverShareCopy || shareBusy) return;
    setShareBusy(true);
    try {
      await shareDiscoverCard({
        cardRef: shareCardRef,
        copy: discoverShareCopy,
        mineUri: topMineUri,
        theirsUri: wave?.theirs.uri ?? null,
      });
    } finally {
      setShareBusy(false);
    }
  }, [discoverShareCopy, shareBusy, topMineUri, wave?.theirs.uri]);

  const showChrome = () => {
    setChrome(true);
    Animated.timing(chromeOpacity, {
      toValue: 1,
      duration: motion.quick,
      useNativeDriver: NATIVE_DRIVER,
    }).start();
    if (chromeTimer.current) clearTimeout(chromeTimer.current);
    chromeTimer.current = setTimeout(() => {
      hideChrome();
    }, motion.chromeHide);
  };

  const hideChrome = () => {
    if (chromeTimer.current) clearTimeout(chromeTimer.current);
    // Settle chrome off even when reduce-motion / Remove animations stops the run.
    startAnimatedWithSettle(
      Animated.timing(chromeOpacity, {
        toValue: 0,
        duration: reduced ? motion.reducedFade : motion.slow,
        useNativeDriver: NATIVE_DRIVER,
      }),
      () => {
        chromeOpacity.setValue(0);
        setChrome(false);
      },
    );
  };

  const finish = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    fade.setValue(1);
    splash.setValue(0);
    sharpen.setValue(1);
    headline.setValue(1);
    setPhase("done");
  };

  useEffect(() => {
    if (!wave || seen.current) return;
    seen.current = true;
    if (isSampleWave(wave.id)) return;
    if (waveOpenClearsNewBadge(fromTab)) {
      markWaveSeen(wave.id);
    }
    // Browsing from the map without a reveal still counts as revealed so
    // foreground auto-reveal / a later push-tap will not surprise-replay.
    if (reveal !== "1") markWaveRevealed(wave.id);
  }, [wave, fromTab, markWaveSeen, markWaveRevealed, reveal]);

  // Load one-time invite gate + configurable invite URL (server default = Play Store).
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const [prompted, url] = await Promise.all([
        readInviteFriendPrompted(),
        fetchInviteUrl(),
      ]);
      if (cancelled) return;
      setInvitePrompted(prompted);
      setInviteUrl(url);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // After reveal + music start finish (phase "done"), wait ~3s then invite once.
  useEffect(() => {
    if (!wave || phase !== "done") return;
    const routeId = typeof id === "string" ? id : "";
    clearInboxAcceptFlight(routeId || wave.id);
  }, [wave, phase, id]);

  useEffect(() => {
    if (phase !== "done") return;
    if (shotWaveSplash || shotWaveDiscover) return;
    if (
      !shouldShowInviteFriendPrompt({
        ceremonyDone: true,
        inviteUrl,
        alreadyPrompted: invitePrompted,
      })
    ) {
      inviteDelayArmedRef.current = false;
      return;
    }
    inviteDelayArmedRef.current = true;
    const timer = setTimeout(() => {
      inviteShownRef.current = true;
      setInviteVisible(true);
    }, INVITE_FRIEND_POST_CEREMONY_DELAY_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [phase, inviteUrl, invitePrompted, shotWaveSplash, shotWaveDiscover]);

  // Leave Wave before the delayed prompt → show once on next Home (still once-only).
  useEffect(() => {
    return () => {
      if (
        shouldDeferInviteFriendToHome({
          delayArmed: inviteDelayArmedRef.current,
          alreadyShown: inviteShownRef.current,
          alreadyPrompted: invitePromptedRef.current,
        })
      ) {
        void markInviteFriendPendingHome();
      }
    };
  }, []);

  const onInvitePromptDone = useCallback(() => {
    inviteShownRef.current = true;
    setInviteVisible(false);
    setInvitePrompted(true);
    void markInviteFriendPrompted();
  }, []);

  useEffect(() => {
    if (!wave) return;
    let cancelled = false;
    if (isSampleWave(wave.id)) {
      setDetail(sampleWaveDetail(wave));
      return;
    }
    if (isDemoWaveId(wave.id)) {
      setDetail({
        mine: { vibe: null, recordingUri: null, emotion: null, topic: null },
        theirs: { vibe: null, recordingUri: null, emotion: null, topic: null },
      });
      return;
    }
    backend
      .getWaveDetail(wave)
      .then((next) => {
        if (!cancelled) setDetail(next);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [wave, backend]);

  // Circles before the photo ceremony (push / first arrival only). Splash audio
  // plays later with the wordmark — not here (avoids double swoosh).
  useEffect(() => {
    if (!wave || phase !== "pulse") return;
    // Wait for Accessibility — unknown must not start full pulse then cancel.
    if (shouldDeferWaveCeremony({ motionReady: motionPref.ready })) return;
    markWaveRevealed(wave.id);
    if (reduced) {
      setPhase("build");
      return;
    }
    const done = setTimeout(() => setPhase("build"), PULSE_MS);
    return () => {
      clearTimeout(done);
    };
  }, [wave, phase, reduced, motionPref.ready, markWaveRevealed]);

  const ceremonyReady = phase !== "pulse";

  useEffect(() => {
    if (!wave || !ceremonyReady) return;
    if (shouldDeferWaveCeremony({ motionReady: motionPref.ready })) return;

    // Reduce-motion (incl. late Accessibility answer / reopen): clear blur now.
    // Must run even when ceremonyFor already marked this id — otherwise a flip
    // from reduced=false→true cancels timers and leaves phase on build/splash.
    // Audio must still play for the RECEIVER (Match already played for the sender).
    if (reduced) {
      const claimed = ceremonyFor.current === wave.id;
      ceremonyFor.current = wave.id;
      finish();
      if (
        shouldPlayWaveCeremonyAudio({
          motionReady: motionPref.ready,
          ceremonyClaimed: claimed,
          reducedSkipVisuals: true,
        })
      ) {
        if (swooshFor.current !== wave.id) {
          swooshFor.current = wave.id;
          void playWaveSwoosh();
        }
        startCeremonyFeelingSongs(wave);
      }
      return;
    }

    if (ceremonyFor.current === wave.id) return;
    ceremonyFor.current = wave.id;
    fade.setValue(0);
    Animated.timing(fade, {
      toValue: 1,
      duration: reduced ? motion.reducedFade : motion.fade,
      useNativeDriver: NATIVE_DRIVER,
    }).start();

    if (shotWaveSplash || shotWaveDiscover) {
      fade.setValue(1);
      splash.setValue(shotWaveSplash ? 1 : 0);
      if (shotWaveDiscover) {
        chromeOpacity.setValue(1);
        panel.setValue(1);
        headline.setValue(1);
      }
      return;
    }

    if (reduced) {
      finish();
      return;
    }

    // Snappy in/out; hold at full opacity so kinship headline is readable (~3–4s).
    const splashInMs = Math.round(motion.waveSplash * 0.42);
    const splashOutMs = Math.round(motion.waveSplash * 0.5);
    const splashTotalMs = splashInMs + KINSHIP_SPLASH_HOLD_MS + splashOutMs;
    const splashStartMs = Math.min(motion.waveBuildUp, 1600);

    const splashAt = setTimeout(() => {
      setPhase("splash");
      // Branded Wave splash = launch ocean swell (not chime.mp3 / wave.mp3).
      if (swooshFor.current !== wave.id) {
        swooshFor.current = wave.id;
        void playWaveSwoosh();
      }
      // Kinship-scaled haptic (expo-haptics) — Heavy for same day, else lighter.
      const haptic =
        kinshipHapticStyle(
          waveKinship(
            { takenAt: wave.mine.takenAt, countryCode: wave.mine.countryCode },
            { takenAt: wave.theirs.takenAt, countryCode: wave.theirs.countryCode },
          ),
        );
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle[haptic]).catch(() => undefined);
      splash.setValue(0);
      Animated.sequence([
        Animated.timing(splash, {
          toValue: 1,
          duration: splashInMs,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: NATIVE_DRIVER,
        }),
        Animated.delay(KINSHIP_SPLASH_HOLD_MS),
        Animated.timing(splash, {
          toValue: 0,
          duration: splashOutMs,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: NATIVE_DRIVER,
        }),
      ]).start();
    }, splashStartMs);

    // After the splash swell: feeling songs (detail vibe, else Wave emotion).
    const musicAt = setTimeout(() => {
      if (!wave) return;
      startCeremonyFeelingSongs(wave);
    }, splashStartMs + splashTotalMs + 200);
    const revealAt = setTimeout(() => {
      setPhase("reveal");
      Animated.timing(sharpen, {
        toValue: 1,
        duration: motion.waveSharpen,
        easing: Easing.out(Easing.quad),
        useNativeDriver: NATIVE_DRIVER,
      }).start();
    }, splashStartMs + splashTotalMs);

    const headlineAt = setTimeout(() => {
      setPhase("done");
      Animated.timing(headline, {
        toValue: 1,
        duration: motion.fade,
        useNativeDriver: NATIVE_DRIVER,
      }).start();
    }, splashStartMs + splashTotalMs + motion.waveSharpen + motion.waveHeadlineDelay);

    timers.current = [splashAt, revealAt, headlineAt, musicAt];
    return () => {
      // Immediate stop — do not fade (audio must not linger after leave).
      haltCeremonyAudio();
    };
    // Ceremony runs once for this Wave after any pulse phase.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wave?.id, ceremonyReady, motionPref.ready, reduced, startCeremonyFeelingSongs]);

  // Receiver: if detail arrives after the music timer with empty clips, start songs.
  useEffect(() => {
    if (!wave || !detail) return;
    if (phase === "pulse" || phase === "build" || phase === "splash") return;
    startCeremonyFeelingSongs(wave);
  }, [wave, detail, phase, startCeremonyFeelingSongs]);

  useEffect(() => {
    const anim = Animated.timing(panel, {
      toValue: details ? 1 : 0,
      duration: reduced ? motion.reducedFade : motion.standard,
      useNativeDriver: NATIVE_DRIVER,
    });
    // Snap end value if Remove animations interrupts the panel slide.
    startAnimatedWithSettle(anim, () => {
      panel.setValue(details ? 1 : 0);
    });
  }, [details, panel, reduced]);

  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dy) > 12 && Math.abs(g.dy) > Math.abs(g.dx),
      onPanResponderRelease: (_e, g) => {
        if (g.dy < -40) setDetails(true);
        else if (g.dy > 40) setDetails(false);
      },
    }),
  ).current;

  if (!wave) {
    if (planetResolve === "loading") {
      return (
        <View style={[styles.root, styles.missing]} accessibilityLabel="Loading Wave">
          <Txt variant="quiet" center tone="secondary">
            Loading Wave…
          </Txt>
        </View>
      );
    }
    return (
      <View style={[styles.root, styles.missing]}>
        <Txt variant="heading" center>
          This Wave isn't here
        </Txt>
        <Button
          kind="soft"
          label="Back"
          onPress={() => closeToOrigin()}
          style={styles.back}
        />
      </View>
    );
  }

  if (phase === "pulse") {
    return (
      <View style={[styles.root, styles.pulse]} accessibilityLabel="Wave arriving">
        <View style={styles.pulseStage}>
          {/* SoftAccent under waterMid — two calm brand blues expanding together. */}
          <View style={styles.pulseUnder} pointerEvents="none">
            <RippleRings size={PULSE_RINGS} rings={3} color={colors.softAccent} />
          </View>
          <RippleRings size={PULSE_RINGS} rings={4} color={colors.waterMid} />
        </View>
      </View>
    );
  }

  const blur = phase === "build" || phase === "splash" ? 16 : 0;
  const mineClip: ClipSource | null =
    detail?.mine.recordingUri ??
    clipSourceFor(detail?.mine.vibe ?? null, wave.mine.photoId);
  const theirsClip: ClipSource | null =
    detail?.theirs.recordingUri ??
    clipSourceFor(detail?.theirs.vibe ?? null, wave.theirs.photoId);
  const mineTitle =
    detail?.mine.recordingUri
      ? "Your recording"
      : clipTitleFor(detail?.mine.vibe ?? null, wave.mine.photoId);
  const theirsTitle =
    detail?.theirs.recordingUri
      ? "Their recording"
      : clipTitleFor(detail?.theirs.vibe ?? null, wave.theirs.photoId);

  const playSide = (side: "mine" | "theirs", source: ClipSource | null) => {
    if (source == null) return;
    // Manual Discover control wins over the ceremony autoplay queue.
    manualClipOverrideRef.current = true;
    if (playing === side) {
      stopClip();
      setPlaying(null);
      return;
    }
    setPlaying(side);
    void playClip(source, () => setPlaying(null), {
      onError: () => setPlaying(null),
    });
  };

  const onReport = async () => {
    if (reporting || reportDone) return;
    setReporting(true);
    try {
      await reportWave(wave, "inappropriate");
      setReportDone(true);
      closeToOrigin();
    } catch {
      setReporting(false);
    }
  };

  const onTapPhotos = () => {
    // Tap during splash / build skips ahead (splash + kinship flourish together).
    if (phase !== "done") {
      finish();
      showChrome();
      return;
    }
    if (details) {
      setDetails(false);
      return;
    }
    if (!chrome) showChrome();
    else hideChrome();
  };

  return (
    <View style={styles.root} {...pan.panHandlers}>
      <Animated.View style={[styles.fill, { opacity: fade }]}>
        <Pressable style={styles.fill} onPress={onTapPhotos}>
          <WaveJoin
            key={wave.id}
            width={width}
            height={height}
            blurRadius={blur}
            top={{
              // Ownership-checked display URI — never a file owned by another Ripple.
              // Demo inbox uses bundled JPEGs (null uris) — same as Waves tab / Match.
              uri: topMineBundled ? null : topMineUri,
              localSource: topMineBundled,
              ownPhotoId:
                topMineBundled || topMineUri ? undefined : wave.mine.photoId,
              recyclingKey: `wave-mine:${wave.id}:${wave.mine.photoId}`,
              blurIn: true,
              blurPreview: true,
              quiet: true,
              accessibilityLabel: "Your photo",
            }}
            bottom={{
              uri: bottomTheirsBundled ? null : wave.theirs.uri,
              localSource: bottomTheirsBundled,
              ownPhotoId:
                bottomTheirsBundled || wave.theirs.uri
                  ? undefined
                  : wave.theirs.photoId,
              recyclingKey: `wave-theirs:${wave.id}:${wave.theirs.photoId}`,
              blurIn: true,
              blurPreview: true,
              quiet: true,
              accessibilityLabel: "Their photo",
            }}
          />
        </Pressable>

        <WaveCelebrationOverlay
          active={phase === "splash" || phase === "reveal"}
          reduced={reduced}
        />

        <Animated.View
          pointerEvents="none"
          style={[
            styles.splash,
            {
              opacity: splash,
              transform: [
                {
                  scale: splash.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.92, 1.03],
                  }),
                },
              ],
            },
          ]}
        >
          {/*
            Kinship lives in the splash box with the Wave wordmark + swoosh
            while photos stay blurred behind — not a later separate overlay.
          */}
          <WaveSplashWordmark>
            {kinship ? (
              <WaveKinshipCelebration
                active={phase === "splash" || shotWaveSplash}
                reduced={reduced}
                kinship={kinship}
              />
            ) : null}
          </WaveSplashWordmark>
        </Animated.View>

        {chrome ? (
          <Animated.View
            pointerEvents={!details ? "auto" : "none"}
            style={[
              styles.chrome,
              {
                paddingTop: insets.top + space.sm,
                paddingBottom: insets.bottom + space.lg,
                opacity: chromeOpacity,
              },
            ]}
          >
            <View style={styles.topRow}>
              <Pressable
                onPress={closeToOrigin}
                hitSlop={layout.hitSlop}
                accessibilityRole="button"
                accessibilityLabel="Close"
                accessibilityHint="Returns to the Waves inbox"
              >
                <SoftIconDisc size={CLOSE_SIZE}>
                  <Icon name="close" color={colors.slate} />
                </SoftIconDisc>
              </Pressable>
              <View style={styles.topRowRight}>
                {discoverShareCopy ? (
                  <Pressable
                    onPress={() => void onShareDiscover()}
                    hitSlop={layout.hitSlop}
                    disabled={shareBusy}
                    accessibilityRole="button"
                    accessibilityLabel="Share discovery"
                    accessibilityHint="Opens the system share sheet with Wave photos and discovery text"
                  >
                    <SoftIconDisc
                      size={CLOSE_SIZE}
                      style={{ backgroundColor: WAVE_PAIR_SHARE_ACCENT_FILL }}
                    >
                      <Icon name="share" color={WAVE_PAIR_SHARE_ON_ACCENT} />
                    </SoftIconDisc>
                  </Pressable>
                ) : null}
                <Pressable
                  onPress={toggleMusicMute}
                  hitSlop={layout.hitSlop}
                  accessibilityRole="button"
                  accessibilityLabel={musicMuted ? "Unmute music" : "Mute music"}
                  accessibilityState={{ checked: musicMuted }}
                  accessibilityHint="Silences or restores Wave pair music for this session"
                >
                  <SoftIconDisc size={CLOSE_SIZE}>
                    <Icon
                      name={musicMuted ? "speakerMuted" : "speaker"}
                      color={colors.slate}
                    />
                  </SoftIconDisc>
                </Pressable>
              </View>
            </View>

            <Animated.View style={{ opacity: headline }}>
              <Pressable
                onPress={() => setDetails(true)}
                hitSlop={layout.hitSlop}
                accessibilityRole="button"
                accessibilityLabel="Discover"
                accessibilityHint="Opens Wave details"
                style={styles.discoverTap}
              >
                {kinship ? (
                  <WaveKinshipDetails
                    kinship={kinship}
                    facts={kinshipFacts}
                    surface="photo"
                  />
                ) : null}
                <Scrim kind="light" style={styles.hint}>
                  <View style={styles.up}>
                    <Icon name="chevron" size={16} color={colors.textSecondary} />
                  </View>
                  <Txt variant="quiet" tone="primary" center>
                    Discover
                  </Txt>
                </Scrim>
              </Pressable>
            </Animated.View>
          </Animated.View>
        ) : null}

        <Animated.View
          pointerEvents={details ? "auto" : "none"}
          style={[
            styles.panel,
            {
              paddingBottom: insets.bottom + space.lg,
              opacity: panel,
              transform: [
                {
                  translateY: panel.interpolate({
                    inputRange: [0, 1],
                    outputRange: [48, 0],
                  }),
                },
              ],
            },
          ]}
        >
          <Frost kind="card" style={styles.panelFrost} contentStyle={styles.panelInner}>
            <Pressable onPress={() => setDetails(false)}>
              <View style={styles.panelHandle} accessibilityLabel="Hide details" />
              {kinship ? (
                <WaveKinshipDetails
                  kinship={kinship}
                  facts={kinshipFacts}
                  surface="sheet"
                  style={styles.sheetHeadline}
                />
              ) : null}
              <Side
                label="You"
                countryLabel={sheetCountries.mine}
                captureCountryCode={wave.mine.captureCountryCode}
                emotion={
                  mineRipple?.emotion ??
                  detail?.mine.emotion ??
                  sampleMeta?.mine?.emotion ??
                  null
                }
                topic={
                  mineRipple?.topic ??
                  mineRipple?.theme ??
                  detail?.mine.topic ??
                  sampleMeta?.mine?.theme ??
                  null
                }
                vibe={detail?.mine.vibe ?? null}
                trackTitle={mineTitle}
                hasClip={mineClip != null}
                playing={playing === "mine"}
                onPlay={() => playSide("mine", mineClip)}
              />
              <Side
                label="Them"
                countryLabel={sheetCountries.theirs}
                captureCountryCode={wave.theirs.captureCountryCode}
                emotion={detail?.theirs.emotion ?? sampleMeta?.theirs?.emotion ?? null}
                topic={detail?.theirs.topic ?? sampleMeta?.theirs?.theme ?? null}
                vibe={detail?.theirs.vibe ?? null}
                trackTitle={theirsTitle}
                hasClip={theirsClip != null}
                playing={playing === "theirs"}
                onPlay={() => playSide("theirs", theirsClip)}
              />
              {describeGap(wave.mine.takenAt, wave.theirs.takenAt) ? (
                <Txt tone="secondary" center style={styles.gap}>
                  {describeGap(wave.mine.takenAt, wave.theirs.takenAt)}
                </Txt>
              ) : null}
              {discoverShareCopy ? (
                <Button
                  kind="main"
                  tone="white"
                  label={shareBusy ? "Sharing…" : "Share discovery"}
                  onPress={() => void onShareDiscover()}
                  busy={shareBusy}
                  style={[
                    styles.shareDiscover,
                    { backgroundColor: WAVE_PAIR_SHARE_ACCENT_FILL },
                  ]}
                  accessibilityHint="Opens the system share sheet with Wave photos and discovery text"
                />
              ) : null}
              <Button
                kind="quiet"
                tone="ember"
                label={reportDone ? "Reported" : "Report this photo"}
                onPress={onReport}
                busy={reporting}
                disabled={reportDone}
                style={styles.report}
              />
              {viewerInWave ? (
                <Pressable
                  onPress={() => {
                    if (undoing || !wave?.id) return;
                    Alert.alert(
                      "Undo Wave?",
                      "This pair leaves Waves caught. The Ripple stays so you can find it again under Ripples received.",
                      [
                        { text: "Keep Wave", style: "cancel" },
                        {
                          text: "Undo Wave",
                          style: "destructive",
                          onPress: () => {
                            setUndoing(true);
                            void (async () => {
                              try {
                                await undoWave(wave.id);
                                setDetails(false);
                                router.replace("/(tabs)/waves");
                              } catch {
                                Alert.alert(
                                  "Couldn't undo",
                                  "The Wave is still here. Try again in a moment.",
                                );
                              } finally {
                                setUndoing(false);
                              }
                            })();
                          },
                        },
                      ],
                    );
                  }}
                  disabled={undoing}
                  accessibilityRole="button"
                  accessibilityLabel="Undo Wave"
                  accessibilityHint="Turns this Wave back into a Ripple in Ripples received"
                  hitSlop={layout.hitSlop}
                  style={styles.undoWave}
                >
                  <Txt variant="quiet" center style={styles.undoWaveText}>
                    {undoing ? "Undoing…" : "Undo Wave"}
                  </Txt>
                </Pressable>
              ) : null}
            </Pressable>
          </Frost>
        </Animated.View>
      </Animated.View>
      <WavePhotoTraceOverlay />
      {discoverShareCopy ? (
        <View style={styles.shareCapture} pointerEvents="none">
          <DiscoverShareCard
            ref={shareCardRef}
            copy={discoverShareCopy}
            mineUri={topMineUri}
            theirsUri={wave.theirs.uri}
          />
        </View>
      ) : null}
      {inviteUrl ? (
        <InviteFriendPrompt
          visible={inviteVisible}
          inviteUrl={inviteUrl}
          onDone={onInvitePromptDone}
        />
      ) : null}
    </View>
  );
}

function Side({
  label,
  countryLabel,
  captureCountryCode,
  emotion,
  topic,
  vibe,
  trackTitle,
  hasClip,
  playing,
  onPlay,
}: {
  label: string;
  /** Full capture-country name from splash helper — null hides the line (no home fallback). */
  countryLabel: string | null;
  captureCountryCode: string | null | undefined;
  emotion: string | null;
  topic: string | null;
  vibe: string | null;
  trackTitle: string | null;
  hasClip: boolean;
  playing: boolean;
  onPlay: () => void;
}) {
  return (
    <View style={styles.side}>
      <Txt variant="quiet" tone="quiet">
        {label}
      </Txt>
      {countryLabel ? (
        <Txt>
          {flagFor(captureCountryCode ?? null)} {countryLabel}
        </Txt>
      ) : null}
      <PhotoMetaChip emotion={emotion} topic={topic} style={styles.sideMeta} />
      {vibe || hasClip ? (
        <Pressable
          onPress={onPlay}
          disabled={!hasClip}
          accessibilityRole="button"
          accessibilityLabel={
            playing
              ? "Stop"
              : trackTitle
                ? `Play ${trackTitle}`
                : "Play feeling"
          }
          style={styles.vibe}
        >
          {hasClip ? <Icon name={playing ? "stop" : "play"} size={18} /> : null}
          <View style={styles.vibeText}>
            <Txt tone="secondary">{vibeFor(vibe)?.label ?? "Sound"}</Txt>
            {trackTitle ? (
              <Txt variant="quiet" tone="quiet">
                {trackTitle}
              </Txt>
            ) : null}
          </View>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  fill: { flex: 1 },
  pulse: { alignItems: "center", justifyContent: "center" },
  pulseStage: {
    width: PULSE_RINGS,
    height: PULSE_RINGS,
    alignItems: "center",
    justifyContent: "center",
  },
  pulseUnder: {
    position: "absolute",
    left: 0,
    top: 0,
  },
  missing: { alignItems: "center", justifyContent: "center", padding: space.xl },
  splash: {
    position: "absolute", left: 0, right: 0, top: 0, bottom: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  chrome: {
    position: "absolute", left: 0, right: 0, top: 0, bottom: 0,
    justifyContent: "space-between",
    paddingHorizontal: space.lg,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: layout.iconButtonSize,
    marginHorizontal: -space.sm,
  },
  topRowRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  },
  sheetHeadline: { marginTop: space.xs, marginBottom: space.md },
  /** Off-screen capture target for Discover share (view-shot Sky 1080×1350). */
  shareCapture: {
    position: "absolute",
    left: -5000,
    top: 0,
    opacity: 1,
  },
  shareDiscover: { marginTop: space.md, alignSelf: "stretch" },
  hint: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    alignSelf: "center",
  },
  discoverTap: {
    alignSelf: "center",
    alignItems: "center",
    justifyContent: "center",
    minHeight: 48,
    paddingHorizontal: space.sm,
  },
  up: { transform: [{ rotate: "-90deg" }] },
  panel: {
    position: "absolute",
    left: space.md,
    right: space.md,
    bottom: 0,
  },
  panelFrost: {
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
  },
  panelInner: { paddingHorizontal: space.lg, paddingTop: space.md },
  panelHandle: {
    alignSelf: "center",
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.line,
    marginBottom: space.lg,
  },
  side: { marginBottom: space.lg, gap: space.xs },
  sideMeta: { alignItems: "flex-start", marginTop: space.xs },
  vibe: { flexDirection: "row", alignItems: "center", gap: space.sm, marginTop: space.xs },
  vibeText: { flex: 1, gap: 2 },
  gap: { marginTop: space.sm },
  report: { marginTop: space.md },
  /** Subtle text link under Report — muted ember, not a button chrome. */
  undoWave: { marginTop: space.md, paddingVertical: space.sm },
  undoWaveText: { color: colors.ember },
  back: { marginTop: space.xl, alignSelf: "center", minWidth: 180 },
});
