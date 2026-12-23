import * as Haptics from "expo-haptics";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  Keyboard,
  Platform,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";

import { Button } from "@/components/Button";
import { ClearTopicPill } from "@/components/ClearTopicPill";
import { EmotionPicker } from "@/components/EmotionPicker";
import { Frost } from "@/components/Frost";
import { Photo } from "@/components/Photo";
import { RippleSentSplash } from "@/components/RippleSentSplash";
import { Screen, type ScreenScroll } from "@/components/Screen";
import {
  SectionHelpButton,
  SectionHelpModal,
} from "@/components/SectionHelp";
import { SongPicker } from "@/components/SongPicker";
import { SoundRecorder } from "@/components/SoundRecorder";
import { GpsAccessModal } from "@/components/GpsAccessModal";
import { LibraryPhotoNoGpsModal } from "@/components/LibraryPhotoNoGpsModal";
import type { GpsAccessModalVariant } from "@/core/gpsAccessModal";
import { TopicPicker } from "@/components/TopicPicker";
import { Txt } from "@/components/Txt";
import { RippleMark } from "@/components/RippleMark";
import { BackendError, errorKind } from "@/backend/types";
import {
  AI_PHOTO_REJECT_MESSAGE,
  isAiPhotoRejectedError,
} from "@/core/aiPhotoReject";
import {
  UPLOAD_COUNTRY_PRIVACY_LINE,
  UPLOAD_FINDING_REGION_MESSAGE,
  UPLOAD_LOCATION_NEEDED_MESSAGE,
  isPhotoGpsRequiredError,
  libraryMissingGps,
} from "@/core/captureCountry";
import { CAPTURE_FIX_TIMEOUT_MS } from "@/core/locationFix";
import { dailyTopicFor } from "@/core/dailyTopic";
import {
  subscribeDailyTopicOverride,
  waitForDailyTopicOverrideForUpload,
} from "@/core/dailyTopicOverrideClient";
import { peekFeatures, subscribeFeatures } from "@/core/features";
import { shouldShowRippleSentWaiting } from "@/core/homeWaiting";
import { uiShotsBuildEnabled } from "@/core/uiShots";
import { wavePhotoSlot } from "@/core/wavePhotoSlot";
import { waveLayoutMetrics } from "@/device/waveLayoutMetrics";
import { sceneFor } from "@/data/scenes";
import { defaultMusicForEmotion } from "@/data/emotionMusic";
import { topicDisplayLabel, topicFor } from "@/data/topics";
import { coordsHere, warmLocation } from "@/device/location";
import { BUILD_80_SHIP_MARKER } from "@/core/libraryGpsUx";
import {
  BUILD_85_AUTOCOMPLETE_MARKER,
  BUILD_87_KEYBOARD_FOCUS_SCROLL_MARKER,
  BUILD_92_DROPDOWN_SUGGESTIONS_MARKER,
  typeAheadKeyboardOpenScrollPad,
} from "@/core/typeAheadFit";
import { resolveLibraryGpsPickModalKind } from "@/device/libraryGpsPickModal";
import { chooseFromLibrary } from "@/device/photos";

import { onScrollY } from "@/hooks/useTypeAheadFit";
import { useAppState } from "@/state/AppState";
import {
  clearDraft,
  exitTodaysTopicFlow,
  getDraft,
  getDraftTopic,
  isDraftTopicLocked,
  isTodaysTopicFlow,
  patchDraftPhotoCoords,
  setDraftEmotion,
  setDraftPhoto,
  setDraftRecording,
  setDraftSong,
  setDraftTopic,
  subscribeDraft,
} from "@/state/draft";
import { useTabBarClearance } from "@/state/TabBarHeight";
import { colors, font, radius, space } from "@/theme";

void BUILD_80_SHIP_MARKER;
void BUILD_85_AUTOCOMPLETE_MARKER;
void BUILD_87_KEYBOARD_FOCUS_SCROLL_MARKER;
void BUILD_92_DROPDOWN_SUGGESTIONS_MARKER;

/** Survives Strict Mode remount so splash dismiss is not fired spuriously. */
let rippleSentBlurTimer: ReturnType<typeof setTimeout> | null = null;

/** Fixed preview width (pt). Height comes from match-screen slotAspect. */
const PREVIEW_WIDTH = 128;
/**
 * Calm RippleMark beside "Send a ripple" — concentric rings, not the wave glyph.
 * Sized to sit with the heading (Match Offer a Ripple uses 48).
 */
const SEND_RIPPLE_MARK_SIZE = 28;

function useDraft() {
  return useSyncExternalStore(subscribeDraft, getDraft, getDraft);
}

function useRecordSoundEnabled() {
  return useSyncExternalStore(subscribeFeatures, () => peekFeatures().recordSound, () => false);
}

function missingHint(photo: boolean, emotion: boolean, topic: boolean): string {
  const missing: string[] = [];
  if (!photo) missing.push("a photo");
  if (!emotion) missing.push("a feeling");
  if (!topic) missing.push("a topic");
  if (missing.length === 0) return "";
  if (missing.length === 1) return `Add ${missing[0]} to upload.`;
  if (missing.length === 2) return `Add ${missing[0]} and ${missing[1]} to upload.`;
  return `Add ${missing[0]}, ${missing[1]} and ${missing[2]} to upload.`;
}

/**
 * Shared compose UI for the Ripple tab (and the legacy /compose redirect).
 * Photo can be missing — Add a photo / Change photo reuse capture + library.
 * Feeling and topic are always available; sound follows the feeling.
 */
export function ComposeRipple({ embeddedInTab = true }: { embeddedInTab?: boolean }) {
  const router = useRouter();
  const params = useLocalSearchParams<{ shot?: string }>();
  const windowDims = useWindowDimensions();
  const metrics = useMemo(
    () => waveLayoutMetrics(),
    [windowDims.width, windowDims.height],
  );
  const slotAspect = wavePhotoSlot(metrics.width, metrics.height).aspectRatio;
  const previewHeight = Math.max(1, Math.round(PREVIEW_WIDTH / slotAspect));
  const {
    sendRipple,
    travelling,
    ripples,
    postSendWaiting,
    postSendRippleOffered,
    dismissPostSendWaiting,
    dismissRippleSentWaiting,
    considerPushPrompt,
  } = useAppState();
  const draft = useDraft();
  const recordSound = useRecordSoundEnabled();
  const tabClearance = useTabBarClearance(space.xl);
  const scrollRef = useRef<ScreenScroll | null>(null);
  const scrollYRef = useRef(0);
  const dismissTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [keyboardScrollPad, setKeyboardScrollPad] = useState(0);

  // Keyboard-open bottom pad so Feeling / Topic can scroll high enough for a
  // multi-row suggestion dropdown instead of stopping at the ScrollView end.
  useEffect(() => {
    const show = Keyboard.addListener(
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow",
      (event) => setKeyboardScrollPad(typeAheadKeyboardOpenScrollPad(event.endCoordinates.height)),
    );
    const hide = Keyboard.addListener(
      Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide",
      () => setKeyboardScrollPad(0),
    );
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  const topicLocked = isDraftTopicLocked();
  const lockedTopicId = topicLocked ? draft.topic : null;
  const lockedLabel = topicDisplayLabel(lockedTopicId) ?? "Today's topic";

  const [sending, setSending] = useState(false);
  const [findingRegion, setFindingRegion] = useState(false);
  const [sent, setSent] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [gpsModalOpen, setGpsModalOpen] = useState(false);
  const [gpsModalVariant, setGpsModalVariant] = useState<GpsAccessModalVariant>("library");
  const [noExifGpsModalOpen, setNoExifGpsModalOpen] = useState(false);
  const [picking, setPicking] = useState(false);
  const [soundHelpOpen, setSoundHelpOpen] = useState(false);

  const openGpsModal = useCallback((variant: GpsAccessModalVariant) => {
    setGpsModalVariant(variant);
    setGpsModalOpen(true);
  }, []);

  /** UI-shot only: force Ripple-sent waiting chrome for headless screenshots. */
  const shotRippleSent =
    uiShotsBuildEnabled() &&
    (params.shot === "ripple-sent" || params.shot === "rippleSent");

  const rippleSentWaiting =
    shotRippleSent ||
    shouldShowRippleSentWaiting({
      hasTravellingRipple: travelling !== null,
      postSendWaiting,
      rippleOffered: postSendRippleOffered,
    });

  // Same moment as the Ripple-sent splash — ask / nudge for notifications.
  useEffect(() => {
    if (!rippleSentWaiting || shotRippleSent) return;
    const timer = setTimeout(() => void considerPushPrompt("post-ripple"), 1200);
    return () => clearTimeout(timer);
  }, [rippleSentWaiting, shotRippleSent, considerPushPrompt]);

  const openMatchForMoreRipples = () => {
    const photoId = travelling?.photoId ?? ripples[0]?.photoId ?? null;
    dismissPostSendWaiting();
    if (photoId) {
      router.replace({ pathname: "/match", params: { photoId } });
      return;
    }
    router.replace("/match");
  };

  useFocusEffect(
    useCallback(() => {
      // Module-level timer: React Strict Mode remounts lose instance refs and
      // would otherwise fire dismiss after Offer/upload landed on the splash.
      if (rippleSentBlurTimer) {
        clearTimeout(rippleSentBlurTimer);
        rippleSentBlurTimer = null;
      }
      if (dismissTimer.current) {
        clearTimeout(dismissTimer.current);
        dismissTimer.current = null;
      }
      return () => {
        // Leaving Ripple after a sent confirmation clears it; do not clear
        // when only remounting, or when opening Match via "Send more ripples".
        rippleSentBlurTimer = setTimeout(() => {
          dismissRippleSentWaiting();
          rippleSentBlurTimer = null;
        }, 100);
        dismissTimer.current = rippleSentBlurTimer;
      };
    }, [dismissRippleSentWaiting]),
  );

  // Keep locked Daily topic pinned; refresh when the moderator override lands.
  useEffect(() => {
    if (!topicLocked) return;
    const syncLockedTopic = () => {
      const resolved = dailyTopicFor().id;
      if (getDraftTopic() !== resolved) {
        setDraftTopic(resolved, {
          locked: true,
          fromTodaysTopic: isTodaysTopicFlow(),
        });
      }
    };
    const unsub = subscribeDailyTopicOverride(syncLockedTopic);
    syncLockedTopic();
    return unsub;
  }, [topicLocked, draft.topic]);

  // Camera snap-first: keep warming GPS while the user picks feeling/topic.
  useEffect(() => {
    const shot = draft.photo;
    if (!shot || shot.source !== "camera" || shot.coords) return;
    warmLocation();
    let cancelled = false;
    void (async () => {
      const coords = await coordsHere({ timeoutMs: CAPTURE_FIX_TIMEOUT_MS });
      if (!cancelled && coords) patchDraftPhotoCoords(coords);
    })();
    return () => {
      cancelled = true;
    };
  }, [draft.photo?.uri, draft.photo?.source, draft.photo?.coords]);

  // Auto-pick a library song when the feeling changes (until the user overrides).
  useEffect(() => {
    if (draft.songTouched) return;
    const next = defaultMusicForEmotion(draft.emotion);
    if (next !== draft.song) setDraftSong(next);
  }, [draft.emotion, draft.song, draft.songTouched]);

  const photo = draft.photo;
  const pickerLocked = sending || sent;
  const canSend =
    Boolean(photo && draft.emotion && draft.topic && draft.song) && !sending && !sent;
  const hint = missingHint(Boolean(photo), Boolean(draft.emotion), Boolean(draft.topic));

  const onEmotion = (next: string | null) => {
    setDraftEmotion(next);
    if (!draft.songTouched) setDraftSong(defaultMusicForEmotion(next));
  };

  const onSong = (next: string) => {
    setDraftSong(next, { touched: true });
  };

  const onTopicChange = (next: string | null) => {
    if (topicLocked) return;
    setDraftTopic(next);
  };

  const addPhotoCamera = () => {
    router.push("/capture");
  };

  const addPhotoLibrary = async () => {
    setProblem(null);
    setGpsModalOpen(false);
    setNoExifGpsModalOpen(false);
    setPicking(true);
    try {
      const chosen = await chooseFromLibrary();
      if (!chosen) return;
      if (libraryMissingGps(chosen.coords)) {
        const modalKind = await resolveLibraryGpsPickModalKind();
        if (modalKind === "gps_access") openGpsModal("library");
        else setNoExifGpsModalOpen(true);
        return;
      }
      setDraftPhoto(chosen);
    } catch (error) {
      if (isAiPhotoRejectedError(error)) {
        setProblem(error.message || AI_PHOTO_REJECT_MESSAGE);
        return;
      }
      setProblem("That photo couldn't be opened. Try another.");
    } finally {
      setPicking(false);
    }
  };

  const send = async () => {
    if (topicLocked) await waitForDailyTopicOverrideForUpload();
    const topicToSend = topicLocked ? dailyTopicFor().id : draft.topic;
    if (!canSend || !photo || !draft.emotion || !topicToSend || !draft.song) return;
    setSending(true);
    setFindingRegion(photo.source === "camera" && !photo.coords);
    setProblem(null);
    setGpsModalOpen(false);
    // Upload moment is silent — Match owns ripple/wave cues; splash owns the swell.
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);

    try {
      const uploaded = await sendRipple({
        photo,
        emotion: draft.emotion,
        topic: topicToSend,
        song: draft.song,
        recording: draft.recording,
      });
      // Upload → Match first. Splash ("Your Ripple is out there") arms only after
      // Offer a Ripple on Match. Close/empty Match returns to /ripple (not /home)
      // via sentThisSession / travelling — see match.tsx close().
      setSent(true);
      setSending(false);
      setFindingRegion(false);
      router.replace({
        pathname: "/match",
        params: { photoId: uploaded.photoId },
      });
      // After Match is on the stack — keep Today's topic heading through Match.
      setTimeout(() => clearDraft({ keepTodaysTopicFlow: true }), 0);
    } catch (error) {
      setSending(false);
      setFindingRegion(false);
      if (isPhotoGpsRequiredError(error)) {
        if (error.message === UPLOAD_LOCATION_NEEDED_MESSAGE) {
          openGpsModal("upload");
        } else {
          setProblem(error.message);
        }
        return;
      }
      if (isAiPhotoRejectedError(error)) {
        setProblem(error.message);
        return;
      }
      const kind = errorKind(error);
      const status = error instanceof BackendError ? error.status : null;
      const serverMessage =
        error instanceof BackendError && error.message.trim() ? error.message.trim() : null;
      setProblem(
        kind === "unreachable"
          ? "Can't reach SameWave right now. Your photo is still here — try again in a moment."
          : kind === "signed-out"
            ? "Your session ended. Sign in again, then upload."
            : status === 429
              ? (serverMessage ?? "You can send up to 30 photos a day. Try again later.")
              : "That moment didn't upload. Please try again.",
      );
    }
  };

  if (rippleSentWaiting && embeddedInTab) {
    return (
      <Screen
        // Same lake scene as Home — no deep ocean canvas / white marks.
        scene={sceneFor.home}
        reserveBottom={tabClearance}
        style={styles.sentScreen}
      >
        <RippleSentSplash
          onUploadNewMoment={() => {
            dismissPostSendWaiting();
            clearDraft();
            setSending(false);
            setSent(false);
            setProblem(null);
          }}
          onSendMoreRipples={openMatchForMoreRipples}
        />
      </Screen>
    );
  }

  return (
    <Screen
      scroll
      scrollRef={scrollRef}
      onScroll={(event) => onScrollY(scrollYRef, event)}
      reserveBottom={embeddedInTab ? tabClearance + keyboardScrollPad : undefined}
      contentBottomPad={embeddedInTab ? undefined : 48 + keyboardScrollPad}
      // Ripple tab: same Home lake scene (not deep ocean + white marks). Compose
      // outside the tab may still wash the chosen photo behind the form.
      photoUri={embeddedInTab ? null : (photo?.uri ?? null)}
      scene={embeddedInTab ? sceneFor.home : sceneFor.composeFallback}
    >
      {/*
        Title bar (Pale moss) sits above the add-photo / photo card (Linen frost)
        so the heading is visually distinct from the compose body.
        Feeling and topic stay available with no photo so selections survive
        a trip to the camera.
      */}
      <Frost
        kind="card"
        style={styles.titleCard}
        contentStyle={[styles.titlePad, styles.titleFill]}
      >
        <View style={styles.sendHeadingRow} accessibilityRole="header">
          <View style={styles.sendLogoMark} accessibilityElementsHidden>
            <RippleMark
              size={SEND_RIPPLE_MARK_SIZE}
              animated={false}
              color={colors.waterMuted}
            />
          </View>
          <Txt variant="heading" style={[styles.sectionBold, styles.sectionTitleRippleType]}>
            Send a ripple
          </Txt>
        </View>
      </Frost>
      <Frost kind="card" style={styles.photoCard} contentStyle={styles.photoCardPad}>
        {photo ? (
          <>
            <View style={[styles.photoWrap, { width: PREVIEW_WIDTH, height: previewHeight }]}>
              <Photo uri={photo.uri} style={styles.photo} accessibilityLabel="Today's photo" />
            </View>
            <View style={styles.photoActions}>
              {Platform.OS !== "web" ? (
                <Button kind="quiet" label="Retake" onPress={addPhotoCamera} />
              ) : null}
              <Button
                kind="quiet"
                label="Choose another"
                onPress={() => void addPhotoLibrary()}
                busy={picking}
              />
            </View>
          </>
        ) : (
          <View style={styles.addPhoto}>
            <Txt variant="heading" style={styles.addPhotoLabel}>
              Add a photo
            </Txt>
            {Platform.OS !== "web" ? (
              <Button label="Open camera" onPress={addPhotoCamera} style={styles.addBtn} />
            ) : null}
            <Button
              kind="soft"
              label="Choose from library"
              onPress={() => void addPhotoLibrary()}
              busy={picking}
              style={styles.addBtn}
            />
          </View>
        )}
      </Frost>

      <Frost kind="card" style={styles.card} contentStyle={styles.cardPad} clip={false}>
        <View>
          <Txt variant="heading" style={[styles.section, styles.sectionBold]}>
            This feels…
          </Txt>
          <EmotionPicker
            value={draft.emotion}
            onChange={onEmotion}
            locked={pickerLocked}
            scrollRef={scrollRef}
            scrollYRef={scrollYRef}
          />
        </View>

        <View>
          <Txt variant="heading" style={[styles.section, styles.sectionBold]}>
            What&apos;s the topic?
          </Txt>
          {topicLocked ? (
            <View style={styles.lockedChip} accessibilityLabel={`Today's topic: ${lockedLabel}`}>
              <Txt variant="quiet" tone="secondary">
                Today&apos;s topic
              </Txt>
              <Txt>{lockedLabel}</Txt>
              <ClearTopicPill
                onPress={exitTodaysTopicFlow}
                accessibilityLabel="Clear"
                style={styles.clearTopic}
              />
            </View>
          ) : (
            <TopicPicker
              value={draft.topic}
              onChange={onTopicChange}
              locked={pickerLocked}
              scrollRef={scrollRef}
              scrollYRef={scrollYRef}
            />
          )}
        </View>

        {draft.emotion ? (
          <>
            <View>
              <View style={[styles.section, styles.soundHeadingRow]}>
                <Txt
                  variant="heading"
                  style={[styles.sectionBold, styles.soundHeading]}
                  accessibilityRole="header"
                >
                  A sound for it
                </Txt>
                <SectionHelpButton
                  onPress={() => setSoundHelpOpen(true)}
                  accessibilityLabel="About A sound for it"
                />
              </View>
              <SongPicker
                value={draft.song}
                onChange={onSong}
                previewSeed={photo?.uri ?? draft.emotion}
                scrollRef={scrollRef}
                scrollYRef={scrollYRef}
              />
            </View>

            {recordSound ? (
              <>
                <Txt variant="heading" style={styles.section}>
                  Record a sound – optional
                </Txt>
                <SoundRecorder value={draft.recording} onChange={setDraftRecording} />
              </>
            ) : null}
          </>
        ) : null}
      </Frost>

      <SectionHelpModal
        visible={soundHelpOpen}
        title="A sound for it"
        body="Picked from how you're feeling — change it if you like."
        onClose={() => setSoundHelpOpen(false)}
      />

      {/* Outside the frost card so a hairline never strikes through the label. */}
      <View style={styles.send}>
        <Button
          kind={canSend || sending || sent ? "main" : "soft"}
          tone={canSend || sending || sent ? "white" : "secondary"}
          label={
            findingRegion
              ? UPLOAD_FINDING_REGION_MESSAGE
              : sending || sent
                ? "Uploading…"
                : "Upload moment"
          }
          onPress={() => void send()}
          busy={sending && !sent}
          disabled={!canSend}
          style={!canSend && !sending ? styles.sendDisabled : styles.sendReady}
          accessibilityHint={canSend ? "Uploads this moment to SameWave" : hint}
        />
        {!canSend && !sending && !findingRegion ? (
          <Txt variant="quiet" tone="secondary" center style={styles.missing}>
            {hint}
          </Txt>
        ) : null}
        {findingRegion ? (
          <Txt variant="quiet" tone="secondary" center style={styles.missing}>
            {UPLOAD_FINDING_REGION_MESSAGE}
          </Txt>
        ) : null}
        {ripples.length === 0 && photo ? (
          <Txt variant="quiet" tone="quiet" center style={styles.missing}>
            {UPLOAD_COUNTRY_PRIVACY_LINE}
          </Txt>
        ) : null}
      </View>

      {problem ? (
        <Txt variant="quiet" tone="ember" center style={styles.problem}>
          {problem}
        </Txt>
      ) : null}
      <GpsAccessModal
        visible={gpsModalOpen}
        variant={gpsModalVariant}
        onClose={() => setGpsModalOpen(false)}
      />
      <LibraryPhotoNoGpsModal
        visible={noExifGpsModalOpen}
        onClose={() => setNoExifGpsModalOpen(false)}
        onChooseAnother={() => {
          setNoExifGpsModalOpen(false);
          void addPhotoLibrary();
        }}
        onTakePhoto={() => {
          setNoExifGpsModalOpen(false);
          addPhotoCamera();
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { marginTop: space.sm, marginBottom: space.md, borderRadius: radius.lg },
  cardPad: { paddingHorizontal: space.lg, paddingBottom: space.lg },
  /** Pale moss title bar — left-aligned, separate from the add-photo card. */
  titleCard: {
    marginTop: space.sm,
    marginBottom: space.sm,
    borderRadius: radius.lg,
    alignSelf: "stretch",
  },
  titlePad: {
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  titleFill: {
    backgroundColor: colors.niceGreen,
  },
  photoCard: { marginTop: 0, marginBottom: space.md, borderRadius: radius.lg },
  photoCardPad: { padding: space.md, alignItems: "center" },
  photoWrap: {
    borderRadius: radius.md,
    overflow: "hidden",
    backgroundColor: colors.surface,
  },
  photo: { width: "100%", height: "100%" },
  photoActions: { marginTop: space.sm, alignItems: "center", gap: space.xs },
  addPhoto: { alignItems: "center", gap: space.sm, paddingVertical: space.md },
  sendHeadingRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-start",
    gap: space.sm,
  },
  sendLogoMark: {
    width: SEND_RIPPLE_MARK_SIZE,
    height: SEND_RIPPLE_MARK_SIZE,
    alignItems: "center",
    justifyContent: "center",
  },
  addPhotoLabel: { fontFamily: font.bold, fontWeight: "700" },
  addBtn: { alignSelf: "stretch" },
  section: { marginTop: space.xl, marginBottom: space.sm },
  sectionBold: { fontFamily: font.bold, fontWeight: "700" },
  /** Shared title typography used by Ripple + Waves section headers. */
  sectionTitleRippleType: { fontSize: 16, lineHeight: 22, letterSpacing: 0 },
  soundHeadingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  },
  soundHeading: { flexShrink: 1, marginBottom: 0 },
  clearTopic: { alignSelf: "flex-start", marginTop: space.xs },
  lockedChip: {
    marginTop: space.sm,
    paddingVertical: space.md,
    paddingHorizontal: space.md,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceTranslucent,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    gap: space.xs,
  },
  send: {
    marginTop: space.md,
    marginBottom: space.sm,
    paddingHorizontal: space.lg,
  },
  /** Inactive Upload — pale fill, grey label, still readable (not opacity-dimmed). */
  sendDisabled: {
    backgroundColor: colors.waterPale,
    borderColor: colors.line,
    opacity: 1,
  },
  sendReady: {
    backgroundColor: colors.brandBlue,
    borderColor: colors.brandBlue,
  },
  missing: { marginTop: space.sm },
  problem: { marginTop: space.md, marginBottom: space.lg, paddingHorizontal: space.lg },
  sentScreen: { flex: 1 },
});
