import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useContext, useEffect, useRef, useState } from "react";
import {
  AppState as NativeAppState,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AccountAvatar } from "@/components/AccountAvatar";
import { BrandMark } from "@/components/BrandMark";
import { Button } from "@/components/Button";
import { GpsAccessModal } from "@/components/GpsAccessModal";
import { LibraryPhotoNoGpsModal } from "@/components/LibraryPhotoNoGpsModal";
import { Frost, FrostIconWell } from "@/components/Frost";
import { HomeIdeaChips } from "@/components/HomeIdeaChips";
import { HomeHelpPopup } from "@/components/HomeHelpPopup";
import { HomeWelcomePopup } from "@/components/HomeWelcomePopup";
import { InviteFriendPrompt } from "@/components/InviteFriendPrompt";
import { Screen } from "@/components/Screen";
import { Txt } from "@/components/Txt";
import {
  AI_PHOTO_REJECT_MESSAGE,
  isAiPhotoRejectedError,
} from "@/core/aiPhotoReject";
import { HOME_HELP_COPY_MARKER } from "@/core/homeHelpCopy";
import { BUILD_79_SHIP_MARKER, BUILD_80_SHIP_MARKER } from "@/core/libraryGpsUx";
import { libraryMissingGps } from "@/core/captureCountry";
import { dailyTopicFor } from "@/core/dailyTopic";
import {
  fetchDailyTopicOverride,
  subscribeDailyTopicOverride,
} from "@/core/dailyTopicOverrideClient";
import { shouldShowInviteFriendOnHome } from "@/core/inviteFriend";
import { fetchInviteUrl } from "@/core/inviteUrlClient";
import { sceneFor } from "@/data/scenes";
import {
  markInviteFriendPrompted,
  readInviteFriendPendingHome,
  readInviteFriendPrompted,
} from "@/device/inviteFriendPrefs";
import { readHomeWelcomeHidden } from "@/device/homeWelcomePrefs";
import { warmLocation } from "@/device/location";
import { resolveLibraryGpsPickModalKind } from "@/device/libraryGpsPickModal";
import { chooseFromLibrary } from "@/device/photos";

void BUILD_79_SHIP_MARKER;
void BUILD_80_SHIP_MARKER;
void HOME_HELP_COPY_MARKER;
import { isWaveSwooshPlaying, playOceanSound, shouldPlayHomeOceanOnFocus } from "@/device/sound";
import { useAppState } from "@/state/AppState";
import { SplashReadyContext } from "@/state/SplashReady";
import type { IdeaChip } from "@/core/homeIdeaChips";
import { setDraftEmotion, setDraftPhoto, setDraftTopic } from "@/state/draft";
import { useTabBarClearance } from "@/state/TabBarHeight";
import { colors, font, layout, space } from "@/theme";

/** Home brand glyph — 30% above the prior 156pt; wordmark text removed. */
export const HOME_BRAND_MARK_SIZE = Math.round(156 * 1.3);

/** Frost for the top brand card over darker mountains + light veil. */
const HOME_CARD_FROST = {
  intensity: 43,
  fill: "rgba(243, 239, 228, 0.62)",
  cardHighlight: "rgba(255, 255, 255, 0.12)",
} as const;

/** Lighter frost for the bottom actions card over pale lake water + stronger veil. */
const HOME_ACTIONS_CARD_FROST = {
  intensity: 28,
  fill: "rgba(243, 239, 228, 0.34)",
  cardHighlight: "rgba(255, 255, 255, 0.04)",
} as const;

/**
 * Home tab: brand, topic, send actions, Account. Default launch tab.
 * Ocean swell: once per cold start (splash, or Home once if splash skipped it).
 * Returning to Home from tabs / background stays silent.
 *
 * Post-send confirmation is only the two-button Ripple splash — never the old
 * one-button "Send another" waiting card. If waiting flags are still set when
 * Home focuses, bounce to the Ripple tab.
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
    postSendWaiting,
    dismissHomePhotoWaiting,
    considerPushPrompt,
  } = useAppState();
  const [problem, setProblem] = useState<string | null>(null);
  const [gpsModalOpen, setGpsModalOpen] = useState(false);
  const [noExifGpsModalOpen, setNoExifGpsModalOpen] = useState(false);
  const [today, setToday] = useState(() => dailyTopicFor());
  /** Deferred invite when Wave was left before the post-ceremony delay fired. */
  const [inviteVisible, setInviteVisible] = useState(false);
  const [inviteUrl, setInviteUrl] = useState<string | null>(null);
  const [welcomeOpen, setWelcomeOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  /** After "Got it" without "Don't show again" — blocks instant re-open while Home stays focused. */
  const welcomePausedWhileOnHomeRef = useRef(false);
  // Measured tab bar height (incl. safe-area pad) + gap — Android gesture / 3-button.
  const tabClearance = useTabBarClearance(space.lg);

  const tryOpenHomeWelcome = useCallback(async () => {
    if (welcomePausedWhileOnHomeRef.current) return;
    const hidden = await readHomeWelcomeHidden();
    if (!hidden) setWelcomeOpen(true);
  }, []);

  // Moderator Daily topic override (null → UTC rotation). Retries while Render wakes.
  useEffect(() => {
    const bumpToday = () => setToday(dailyTopicFor());
    const unsub = subscribeDailyTopicOverride(bumpToday);
    void fetchDailyTopicOverride().then(bumpToday);
    return unsub;
  }, []);

  // Two-button splash lives on Ripple — never keep post-send chrome on Home.
  useEffect(() => {
    if (!postSendWaiting || !travelling) return;
    router.replace("/ripple");
  }, [postSendWaiting, travelling, router]);

  // One-time invite deferred from Wave leave — still once-only via prompted flag.
  useFocusEffect(
    useCallback(() => {
      warmLocation();
    }, []),
  );

  useFocusEffect(
    useCallback(() => {
      void tryOpenHomeWelcome();
      const sub = NativeAppState.addEventListener("change", (state) => {
        if (state === "background" || state === "inactive") {
          welcomePausedWhileOnHomeRef.current = false;
          return;
        }
        if (state === "active") void tryOpenHomeWelcome();
      });
      return () => {
        sub.remove();
        welcomePausedWhileOnHomeRef.current = false;
      };
    }, [tryOpenHomeWelcome]),
  );

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      void (async () => {
        const [pending, prompted, url] = await Promise.all([
          readInviteFriendPendingHome(),
          readInviteFriendPrompted(),
          fetchInviteUrl(),
        ]);
        if (cancelled) return;
        setInviteUrl(url);
        if (
          shouldShowInviteFriendOnHome({
            pendingFromWave: pending,
            inviteUrl: url,
            alreadyPrompted: prompted,
          })
        ) {
          setInviteVisible(true);
        }
      })();
      return () => {
        cancelled = true;
      };
    }, []),
  );

  const onInvitePromptDone = useCallback(() => {
    setInviteVisible(false);
    void markInviteFriendPrompted();
  }, []);

  // Post-Ripple push: system prompt when undetermined; settings nudge when denied.
  useEffect(() => {
    if (!postSendWaiting) return;
    const timer = setTimeout(() => void considerPushPrompt("post-ripple"), 1500);
    return () => clearTimeout(timer);
  }, [postSendWaiting, considerPushPrompt]);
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

  const beginFromChip = (chip: IdeaChip) => {
    setProblem(null);
    setGpsModalOpen(false);
    setDraftEmotion(chip.emotionId);
    setDraftTopic(chip.topicId);
    router.push("/capture");
  };

  const beginCompose = async (topicId: string | null, locked = false) => {
    setProblem(null);
    setGpsModalOpen(false);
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
          const modalKind = await resolveLibraryGpsPickModalKind();
          if (modalKind === "gps_access") setGpsModalOpen(true);
          else setNoExifGpsModalOpen(true);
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
            onPress={() => setHelpOpen(true)}
            hitSlop={layout.hitSlop}
            accessibilityRole="button"
            accessibilityLabel="How SameWave works"
            style={styles.toolbarHit}
          >
            <FrostIconWell>
              <Txt tone="moon" style={styles.welcomeGlyph}>
                ?
              </Txt>
            </FrostIconWell>
          </Pressable>
          <AccountAvatar onPress={() => router.push("/account")} />
        </View>

        <View style={styles.mainColumn}>
          {/*
            Flex spacer keeps the frost cards pinned above the tab bar while
            guaranteeing clearance under the top toolbar (S25 / cutouts — the
            old flex-end stack could grow upward under Help / Account).
          */}
          <View style={styles.sceneSpacer} />
          <View
            style={[styles.pinned, { paddingBottom: tabClearance }]}
            accessibilityLabel="Home cards"
          >
            <Frost kind="card" style={styles.brandCard} contentStyle={styles.brand} {...HOME_CARD_FROST}>
              <BrandMark size={HOME_BRAND_MARK_SIZE} />
              <Txt tone="secondary" center style={styles.tagline}>
                Someone, somewhere is{"\n"}having a similar moment.
              </Txt>
              <Txt tone="secondary" center style={styles.brandLine}>
                Send a Ripple, Catch a Wave
              </Txt>
            </Frost>

            <HomeIdeaChips onPick={beginFromChip} />
            <Frost kind="card" style={styles.actionsCard} contentStyle={styles.actions} {...HOME_ACTIONS_CARD_FROST}>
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
                label="Capture today's topic"
                onPress={() => void beginCompose(today.id, true)}
                style={{ ...styles.actionGap, ...styles.todayTopicCta }}
                accessibilityHint={`Starts a Ripple locked to today's topic: ${today.label}`}
              />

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
      </View>
      <HomeWelcomePopup
        visible={welcomeOpen}
        onClose={() => {
          welcomePausedWhileOnHomeRef.current = true;
          setWelcomeOpen(false);
        }}
      />
      <HomeHelpPopup visible={helpOpen} onClose={() => setHelpOpen(false)} />
      {inviteUrl ? (
        <InviteFriendPrompt
          visible={inviteVisible}
          inviteUrl={inviteUrl}
          onDone={onInvitePromptDone}
        />
      ) : null}
      <GpsAccessModal
        visible={gpsModalOpen}
        variant="library"
        onClose={() => setGpsModalOpen(false)}
      />
      <LibraryPhotoNoGpsModal
        visible={noExifGpsModalOpen}
        onClose={() => setNoExifGpsModalOpen(false)}
        onChooseAnother={() => {
          setNoExifGpsModalOpen(false);
          void (async () => {
            try {
              const picked = await chooseFromLibrary();
              if (!picked) return;
              if (libraryMissingGps(picked.coords)) {
                const modalKind = await resolveLibraryGpsPickModalKind();
                if (modalKind === "gps_access") setGpsModalOpen(true);
                else setNoExifGpsModalOpen(true);
                return;
              }
              setDraftPhoto(picked);
              router.replace("/ripple");
            } catch (error) {
              setProblem(
                isAiPhotoRejectedError(error)
                  ? error.message || AI_PHOTO_REJECT_MESSAGE
                  : "That photo couldn't be opened. Try another.",
              );
            }
          })();
        }}
        onTakePhoto={() => {
          setNoExifGpsModalOpen(false);
          router.push("/capture");
        }}
      />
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
    marginBottom: space.sm,
    paddingBottom: space.xs,
  },
  mainColumn: {
    flex: 1,
    width: "100%",
    minHeight: 0,
  },
  sceneSpacer: {
    flex: 1,
    minHeight: space.md,
  },
  toolbarHit: {
    minWidth: layout.iconButtonSize,
    minHeight: layout.iconButtonSize,
    alignItems: "center",
    justifyContent: "center",
  },
  welcomeGlyph: {
    fontSize: 20,
    fontFamily: font.bold,
    lineHeight: 22,
  },
  /** Frost cards sit above the tab bar; sceneSpacer above absorbs leftover height. */
  pinned: {
    flexShrink: 0,
    width: "100%",
    gap: space.xs,
  },
  brandCard: {
    width: "100%",
    overflow: "visible",
  },
  brand: {
    alignItems: "center",
    justifyContent: "center",
    width: "100%",
    paddingTop: space.lg,
    paddingBottom: space.md,
    paddingHorizontal: space.lg,
    gap: space.md,
    overflow: "visible",
    // Logo-only (no wordmark): room for ~203pt glyph + taglines on small phones.
    minHeight: 262,
  },
  tagline: { maxWidth: 300 },
  /** Same size/colour as the tagline above; Inter_700Bold. */
  brandLine: { maxWidth: 300, fontFamily: font.bold },
  actionsCard: {
    width: "100%",
  },
  actions: {
    width: "100%",
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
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
