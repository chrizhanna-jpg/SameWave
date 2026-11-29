import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useContext, useEffect, useState } from "react";
import { Platform, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AccountAvatar } from "@/components/AccountAvatar";
import { BrandMark } from "@/components/BrandMark";
import { Button } from "@/components/Button";
import { Frost, FrostIconWell } from "@/components/Frost";
import { Icon } from "@/components/Icon";
import { RippleRings } from "@/components/RippleRings";
import { Screen } from "@/components/Screen";
import { Txt } from "@/components/Txt";
import {
  AI_PHOTO_REJECT_MESSAGE,
  isAiPhotoRejectedError,
} from "@/core/aiPhotoReject";
import {
  PHOTO_GPS_REQUIRED_MESSAGE,
  libraryMissingGps,
} from "@/core/captureCountry";
import { dailyTopicFor } from "@/core/dailyTopic";
import { homeWaitingCopy, shouldShowHomeWaiting } from "@/core/homeWaiting";
import { sceneFor } from "@/data/scenes";
import { chooseFromLibrary } from "@/device/photos";
import { isWaveSwooshPlaying, playOceanSound, shouldPlayHomeOceanOnFocus } from "@/device/sound";
import { useAppState } from "@/state/AppState";
import { SplashReadyContext } from "@/state/SplashReady";
import { setDraftPhoto, setDraftTopic } from "@/state/draft";
import { useTabBarClearance } from "@/state/TabBarHeight";
import { colors, font, layout, space } from "@/theme";

/**
 * Home tab: brand, topic, send actions, Account. Default launch tab.
 * Ocean swell: once per cold start (splash, or Home once if splash skipped it).
 * Returning to Home from tabs / background stays silent. Post-upload waiting
 * shows once after upload; Ripple-sent confirmation only after a Match offer.
 *
 * Help + Account sit in a fixed top toolbar (safe-area aware). The two Frost
 * cards pin above the absolute tab bar so they never slide under it.
 */
export default function HomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const splashReady = useContext(SplashReadyContext);
  const {
    travelling,
    sync,
    shouldAskForPushes,
    askForPushes,
    postSendWaiting,
    postSendRippleOffered,
    dismissPostSendWaiting,
    dismissHomePhotoWaiting,
  } = useAppState();
  const [sendingAnother, setSendingAnother] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  // Ripple-sent chrome lives on the Ripple tab; Home only keeps photo-only wait.
  const waiting = shouldShowHomeWaiting({
    hasTravellingRipple: travelling !== null,
    postSendWaiting,
    sendingAnother,
    rippleOffered: postSendRippleOffered,
  });
  const waitingCopy = homeWaitingCopy({
    rippleOffered: false,
  });
  const today = dailyTopicFor();
  // Measured tab bar height (incl. safe-area pad) + gap — Android gesture / 3-button.
  const tabClearance = useTabBarClearance(space.lg);

  useEffect(() => {
    setSendingAnother(false);
  }, [travelling?.photoId]);

  useEffect(() => {
    if (!waiting || !shouldAskForPushes) return;
    const timer = setTimeout(() => void askForPushes(), 1500);
    return () => clearTimeout(timer);
  }, [waiting, shouldAskForPushes, askForPushes]);

  const playedForFocus = React.useRef(false);
  /** Deferred so React Strict Mode remounts cancel before waiting is cleared. */
  const dismissTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (dismissTimer.current) {
        clearTimeout(dismissTimer.current);
        dismissTimer.current = null;
      }
      playedForFocus.current = false;
      let cancelled = false;
      const tryPlay = () => {
        if (cancelled || playedForFocus.current) return;
        if (!splashReady) return;
        if (isWaveSwooshPlaying()) {
          setTimeout(tryPlay, 200);
          return;
        }
        playedForFocus.current = true;
        // Skip the first Home focus right after splash — swell already played.
        if (!shouldPlayHomeOceanOnFocus()) return;
        void playOceanSound();
      };
      tryPlay();
      return () => {
        cancelled = true;
        // Leaving Home clears photo-only wait so re-entry shows send buttons.
        // Do not wipe Ripple-sent rings confirmation (Ripple tab owns that).
        dismissTimer.current = setTimeout(() => {
          dismissHomePhotoWaiting();
          dismissTimer.current = null;
        }, 100);
      };
    }, [splashReady, dismissHomePhotoWaiting]),
  );

  const beginCompose = async (topicId: string | null, locked = false) => {
    setProblem(null);
    setDraftTopic(topicId, {
      locked: locked && topicId !== null,
      // Only the Today's topic button sets the reinforcing heading gate.
      fromTodaysTopic: locked && topicId !== null,
    });
    if (Platform.OS === "web") {
      try {
        const photo = await chooseFromLibrary();
        if (!photo) {
          setDraftTopic(null);
          return;
        }
        if (libraryMissingGps(photo.coords)) {
          setDraftTopic(null);
          setProblem(PHOTO_GPS_REQUIRED_MESSAGE);
          return;
        }
        setDraftPhoto(photo);
        router.replace("/ripple");
      } catch (error) {
        setDraftTopic(null);
        setProblem(
          isAiPhotoRejectedError(error)
            ? error.message || AI_PHOTO_REJECT_MESSAGE
            : "That photo couldn't be opened. Try another.",
        );
      }
      return;
    }
    // Camera first; capture replaces into the Ripple tab with the photo.
    router.push("/capture");
  };

  return (
    <Screen
      scene={sceneFor.home}
      style={styles.screen}
      // Cards are pinned in the footer; Screen itself must not scroll them.
      // Top chrome is owned by the toolbar (safe-area) — skip Screen's top pad.
      bare
      reserveBottom={0}
    >
      <View style={styles.body}>
        {/*
          Fixed toolbar — not in a collapsing scroll strip. The old 3×48 top
          margin pushed Help/Account below the visible area once cards were
          pinned, so they sat under the status bar / cutout.
        */}
        <View
          style={[
            styles.toolbar,
            {
              paddingTop: insets.top + space.sm,
              minHeight: insets.top + space.sm + layout.iconButtonSize,
            },
          ]}
          accessibilityLabel="Home toolbar"
        >
          <Pressable
            onPress={() => router.push("/how-it-works")}
            hitSlop={layout.hitSlop}
            accessibilityRole="button"
            accessibilityLabel="How it works"
            style={styles.toolbarHit}
          >
            <FrostIconWell>
              <Icon name="help" size={22} color={colors.waterMuted} />
            </FrostIconWell>
          </Pressable>
          <AccountAvatar onPress={() => router.push("/account")} />
        </View>

        <View
          style={[styles.pinned, { paddingBottom: tabClearance }]}
          accessibilityLabel="Home cards"
        >
          <Frost kind="card" style={styles.brandCard} contentStyle={styles.brand}>
            {waiting ? (
              <>
                <RippleRings size={160} />
                <Txt variant="title" center style={styles.brandTitle}>
                  {waitingCopy.title}
                </Txt>
                <Txt tone="secondary" center style={styles.tagline}>
                  {waitingCopy.tagline}
                </Txt>
                {waitingCopy.caption ? (
                  <Txt
                    variant="quiet"
                    tone="quiet"
                    center
                    style={styles.caption}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.85}
                  >
                    {waitingCopy.caption}
                  </Txt>
                ) : null}
              </>
            ) : (
              <>
                <BrandMark size={120} withName />
                <Txt tone="secondary" center style={styles.tagline}>
                  Someone, somewhere is having a similar moment.
                </Txt>
                <Txt tone="secondary" center style={styles.brandLine}>
                  Send a Ripple, Catch a Wave
                </Txt>
              </>
            )}
          </Frost>

          <Frost kind="card" style={styles.actionsCard} contentStyle={styles.actions}>
            {waiting ? (
              <Button
                kind="soft"
                label="Send another"
                onPress={() => {
                  setSendingAnother(true);
                  dismissPostSendWaiting();
                }}
                style={styles.actionGap}
              />
            ) : (
              <>
                <Button
                  label="Capture a moment"
                  tone="white"
                  onPress={() => void beginCompose(null, false)}
                  style={{ ...styles.actionGap, ...styles.captureMoment }}
                  accessibilityHint="Opens the camera, then the Ripple tab to upload"
                />
                <Txt
                  variant="quiet"
                  tone="secondary"
                  center
                  style={styles.todayTopic}
                  accessibilityLabel={`Today's topic: ${today.label}`}
                >
                  Today&apos;s topic:{" "}
                  <Txt variant="quiet" tone="moon" style={styles.todayTopicLabel}>
                    {today.label}
                  </Txt>
                </Txt>
                <Button
                  kind="soft"
                  label="Today's topic"
                  onPress={() => void beginCompose(today.id, true)}
                  style={{ ...styles.actionGap, ...styles.todayTopicCta }}
                  accessibilityHint="Starts a Ripple locked to today's topic"
                />
              </>
            )}

            {problem ? (
              <Txt variant="quiet" tone="ember" center style={styles.actionGap}>
                {problem}
              </Txt>
            ) : null}
            {sync === "offline" ? (
              <Txt variant="quiet" tone="secondary" center style={styles.actionGap}>
                Can&apos;t reach SameWave right now. It will keep trying.
              </Txt>
            ) : null}
          </Frost>
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  body: {
    flex: 1,
    width: "100%",
    maxWidth: layout.maxContentWidth,
    alignSelf: "center",
    paddingHorizontal: space.lg,
  },
  toolbar: {
    flexShrink: 0,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: space.md,
    paddingBottom: space.sm,
    zIndex: 2,
  },
  toolbarHit: {
    minWidth: layout.iconButtonSize,
    minHeight: layout.iconButtonSize,
    alignItems: "center",
    justifyContent: "center",
  },
  /** Non-scrolling footer: both cards sit just above the absolute tab bar. */
  pinned: {
    flex: 1,
    flexShrink: 1,
    width: "100%",
    gap: space.md,
    justifyContent: "flex-end",
  },
  brandCard: {
    width: "100%",
  },
  brand: {
    alignItems: "center",
    justifyContent: "center",
    width: "100%",
    paddingVertical: space.xl,
    paddingHorizontal: space.lg,
    gap: space.md,
    minHeight: 220,
  },
  brandTitle: { marginTop: space.sm },
  tagline: { maxWidth: 300 },
  /** Same size/colour as the tagline above; Inter_700Bold. */
  brandLine: { maxWidth: 300, fontFamily: font.bold },
  caption: { alignSelf: "stretch", maxWidth: 320, paddingHorizontal: space.sm },
  actionsCard: {
    width: "100%",
  },
  actions: {
    width: "100%",
    paddingHorizontal: space.lg,
    paddingVertical: space.lg,
    gap: space.sm,
  },
  actionGap: { alignSelf: "stretch" },
  /** BrandMark icon dominant blue (#28A0F8); ink text for AA. */
  captureMoment: {
    backgroundColor: colors.brandBlue,
    borderColor: colors.brandBlue,
  },
  /** "Today's topic: <label>" — one run; topic colour wraps only if needed. */
  todayTopic: {
    alignSelf: "stretch",
    paddingHorizontal: space.sm,
    paddingTop: space.xs,
  },
  todayTopicLabel: {
    fontFamily: font.bold,
  },
  /**
   * Today's topic CTA — lighter secondary vs Capture (brandBlue): softAccent
   * fill with default primary ink for AA.
   */
  todayTopicCta: {
    backgroundColor: colors.softAccent,
    borderColor: colors.softAccent,
  },
});
