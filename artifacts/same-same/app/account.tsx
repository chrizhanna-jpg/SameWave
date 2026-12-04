import * as ExpoLinking from "expo-linking";
import { useFocusEffect } from "expo-router";
import { Alert, Linking, Platform, Pressable, StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import React, { useCallback, useState } from "react";

import { Button } from "@/components/Button";
import { Frost } from "@/components/Frost";
import { Header } from "@/components/Header";
import { MusicCreditsExpand } from "@/components/MusicCreditsExpand";
import { Photo } from "@/components/Photo";
import { Screen } from "@/components/Screen";
import { Txt } from "@/components/Txt";
import { errorKind } from "@/backend/types";
import { apiOrigin, appVersionLabel, LEGAL_LINKS } from "@/config/env";
import { flagFor, nameFor } from "@/data/countries";
import { sceneFor } from "@/data/scenes";
import {
  cancelScheduledLocalNotifications,
  enablePushes,
  pushPermission,
  remotePushUnavailable,
  scheduleLocalWaveNotification,
  type PushPermission,
} from "@/device/push";
import {
  readNotificationsEnabled,
  writeNotificationsEnabled,
} from "@/device/notificationPrefs";
import {
  PAST_MOMENTS_EMPTY,
  type PastMoment,
} from "@/core/pastMoments";
import { stripPreviewOnlyWaves } from "@/core/stripSampleWaves";
import { testPhotosBuildEnabled } from "@/core/testPhotos";
import { useAppState } from "@/state/AppState";
import { useSession } from "@/state/session";
import { colors, radius, space } from "@/theme";

/** Chris-approved confirm copy (29 Nov) before DELETE /api/users/me. */
export const DELETE_ACCOUNT_CONFIRM_TITLE = "Delete your SameWave account?";
export const DELETE_ACCOUNT_CONFIRM_BODY =
  "This permanently deletes your photos, Waves, and sign-in. This can’t be undone.";
export const DELETE_ACCOUNT_CONFIRM_CANCEL = "Cancel";
export const DELETE_ACCOUNT_CONFIRM_CONFIRM = "Delete forever";

/** Total mutual Waves on Account — real only (samples excluded). */
export const WAVES_MADE_LABEL = "Waves made";

/** Preview / __DEV__ link to the location diagnostic (stubbed in production exports). */
function LocationDiagAccountRow() {
  if (!__DEV__ && process.env.EXPO_PUBLIC_TEST_PHOTOS !== "1") return null;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const mod = require("../assets/test-photos/LocationDiagAccountRow") as {
    LocationDiagAccountRow?: React.ComponentType | null;
  };
  const Row = mod.LocationDiagAccountRow;
  return Row ? <Row /> : null;
}

/** Quiet place for country, past moments, notifications, legal, and sign out. */
export default function AccountScreen() {
  const router = useRouter();
  const session = useSession();
  const {
    countryCode,
    history,
    waves,
    deletePhoto,
    deleteAccount,
    askForPushes,
    shouldAskForPushes,
    backend,
    ensureRippleForMatch,
  } = useAppState();
  const [permission, setPermission] = useState<PushPermission | null>(null);
  const [inAppOn, setInAppOn] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [testPushBusy, setTestPushBusy] = useState(false);
  const [notifBusy, setNotifBusy] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [pastMoments, setPastMoments] = useState<PastMoment[] | null>(null);
  const [pastMomentsError, setPastMomentsError] = useState(false);
  const samplesAvailable = testPhotosBuildEnabled();
  /** Real mutual Waves only — heading total moved here from the Waves tab. */
  const realWaves = stripPreviewOnlyWaves(waves, samplesAvailable);
  const wavesMadeCount = realWaves.length;

  const refreshNotificationState = useCallback(async () => {
    const [perm, enabled] = await Promise.all([
      pushPermission(),
      readNotificationsEnabled(),
    ]);
    setPermission(perm);
    setInAppOn(enabled);
  }, []);

  const refreshPastMoments = useCallback(async () => {
    try {
      const rows = await backend.listPastMoments();
      setPastMoments(rows);
      setPastMomentsError(false);
    } catch {
      // Older API or offline — fall back to device history below.
      setPastMoments(null);
      setPastMomentsError(true);
    }
  }, [backend]);

  useFocusEffect(
    useCallback(() => {
      void refreshNotificationState();
      void refreshPastMoments();
    }, [refreshNotificationState, refreshPastMoments]),
  );

  const onDelete = (photoId: string) => {
    Alert.alert("Delete this Ripple?", "It leaves your history on this phone and the server.", [
      { text: "Keep", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => {
          setBusyId(photoId);
          void deletePhoto(photoId)
            .then(() => {
              setPastMoments((prev) =>
                prev ? prev.filter((m) => m.id !== photoId) : prev,
              );
            })
            .catch(() => {
              Alert.alert(
                "Couldn't delete",
                "Try again in a moment. If the photo already looks blank, it may already be gone on the server.",
              );
            })
            .finally(() => setBusyId(null));
        },
      },
    ]);
  };

  const onMatchAgain = (moment: PastMoment) => {
    if (busyId) return;
    setBusyId(moment.id);
    void (async () => {
      try {
        // Extend expiry / re-activate before image load + Match (echo-kept safe).
        const reactivated = await backend.reactivatePhoto(moment.id);
        ensureRippleForMatch({
          photoId: reactivated.id,
          sentAt: moment.createdAt,
          theme: reactivated.theme || moment.theme,
          tags: reactivated.tags.length ? reactivated.tags : moment.tags,
          subjects: reactivated.subjects.length
            ? reactivated.subjects
            : moment.subjects,
          emotion: moment.emotion,
          musicGenre: reactivated.musicGenre ?? moment.musicGenre,
        });
        router.push({
          pathname: "/match",
          params: { photoId: reactivated.id },
        });
      } catch (error) {
        Alert.alert(
          "Couldn't open Match",
          errorKind(error) === "unreachable"
            ? "Can't reach SameWave right now. Try again in a moment."
            : "Try again in a moment.",
        );
      } finally {
        setBusyId(null);
      }
    })();
  };

  const onDeleteAccount = () => {
    if (deleteBusy) return;
    Alert.alert(DELETE_ACCOUNT_CONFIRM_TITLE, DELETE_ACCOUNT_CONFIRM_BODY, [
      { text: DELETE_ACCOUNT_CONFIRM_CANCEL, style: "cancel" },
      {
        text: DELETE_ACCOUNT_CONFIRM_CONFIRM,
        style: "destructive",
        onPress: () => {
          setDeleteBusy(true);
          void deleteAccount()
            .then(() => session.signOut())
            .catch(() => {
              Alert.alert(
                "Couldn't delete account",
                "Try again in a moment. If this keeps happening, use Data deletion below or email samewaveripple@gmail.com.",
              );
            })
            .finally(() => setDeleteBusy(false));
        },
      },
    ]);
  };

  const notificationsLabel = () => {
    if (!inAppOn) return "Off";
    if (permission === "unsupported") return "On — not available on this device";
    if (permission === "granted") return "On";
    if (permission === "denied") return "On — open Settings to allow";
    return shouldAskForPushes ? "On — ask after your next Ripple" : "On — tap to allow";
  };

  const setNotifications = async (next: boolean) => {
    if (notifBusy) return;
    setNotifBusy(true);
    try {
      await writeNotificationsEnabled(next);
      setInAppOn(next);
      if (!next) {
        await cancelScheduledLocalNotifications();
        const address = await enablePushes({ ask: false });
        if (address) {
          await backend.unregisterPushToken(address).catch(() => undefined);
        }
      } else if (permission === "granted") {
        const address = await enablePushes({ ask: false });
        if (address) {
          await backend
            .registerPushToken(address, Platform.OS === "ios" ? "ios" : "android")
            .catch(() => undefined);
        }
      } else if (permission === "undetermined") {
        const nextPerm = await askForPushes();
        setPermission(nextPerm);
      } else if (permission === "denied") {
        void Linking.openSettings();
      }
      await refreshNotificationState();
    } finally {
      setNotifBusy(false);
    }
  };

  return (
    <Screen scroll scene={sceneFor.account}>
      <Header />
      <Frost kind="card" style={styles.card} contentStyle={styles.cardPad}>
        <Txt variant="title">Account</Txt>

        <Txt variant="heading" style={styles.sectionFirst}>
          Past moments
        </Txt>
        {(() => {
          // Server list when available; device history fallback if /photos/mine fails.
          const fromServer = pastMoments !== null;
          const rows: Array<{
            photoId: string;
            uri: string | null;
            waveId: string | null;
            moment: PastMoment | null;
          }> = fromServer
            ? pastMoments.map((m) => {
                const local = history.find((h) => h.photoId === m.id);
                const wave =
                  (m.waveId
                    ? waves.find((w) => w.id === m.waveId)
                    : null) ??
                  waves.find(
                    (w) =>
                      w.mine.photoId === m.id || w.theirs.photoId === m.id,
                  );
                return {
                  photoId: m.id,
                  uri: local?.uri ?? wave?.mine.uri ?? null,
                  waveId: wave?.id ?? m.waveId,
                  moment: m,
                };
              })
            : history.map((photo) => {
                const paired = waves.find(
                  (w) =>
                    w.mine.photoId === photo.photoId ||
                    w.theirs.photoId === photo.photoId,
                );
                return {
                  photoId: photo.photoId,
                  uri: photo.uri,
                  waveId: paired?.id ?? null,
                  moment: null,
                };
              });

          if (pastMoments === null && !pastMomentsError && rows.length === 0) {
            return (
              <Txt tone="secondary" style={styles.empty}>
                …
              </Txt>
            );
          }
          if (rows.length === 0) {
            return (
              <Txt tone="secondary" style={styles.empty}>
                {PAST_MOMENTS_EMPTY}
              </Txt>
            );
          }
          return (
            <>
              <View style={styles.pairList}>
                {rows.map((row) => {
                  const paired = row.waveId
                    ? waves.find((w) => w.id === row.waveId)
                    : waves.find(
                        (w) =>
                          w.mine.photoId === row.photoId ||
                          w.theirs.photoId === row.photoId,
                      );
                  const canMatchAgain = !paired && !row.waveId;
                  return (
                    <Pressable
                      key={row.photoId}
                      onPress={() => {
                        if (paired || row.waveId) {
                          router.push({
                            pathname: "/wave/[id]",
                            params: { id: paired?.id ?? row.waveId! },
                          });
                          return;
                        }
                        if (row.moment) {
                          onMatchAgain(row.moment);
                          return;
                        }
                        // Device-fallback unpaired: reactivate then Match.
                        onMatchAgain({
                          id: row.photoId,
                          createdAt: new Date().toISOString(),
                          theme: null,
                          tags: [],
                          subjects: [],
                          emotion: null,
                          musicGenre: null,
                          expiresAt: null,
                          expired: false,
                          echoAttached: false,
                          waveId: null,
                        });
                      }}
                      onLongPress={() => onDelete(row.photoId)}
                      accessibilityRole="button"
                      accessibilityLabel={
                        paired || row.waveId
                          ? "Past moment with a Wave. Tap to open the pair. Long press to delete."
                          : "Past moment. Tap to Match again. Long press to delete."
                      }
                      style={styles.pairRow}
                    >
                      <View style={styles.pairThumbsWrap}>
                        <View style={styles.pairThumbs}>
                          {paired ? (
                            <>
                              <Photo
                                uri={paired.mine.uri}
                                ownPhotoId={paired.mine.photoId}
                                onUnavailable={() => {
                                  /* Unavailable label is enough; long-press still deletes. */
                                }}
                                style={styles.pairThumb}
                              />
                              <Photo
                                uri={paired.theirs.uri}
                                onUnavailable={() => {
                                  /* Unavailable label is enough; long-press still deletes. */
                                }}
                                style={styles.pairThumb}
                              />
                            </>
                          ) : (
                            <Photo
                              uri={row.uri}
                              ownPhotoId={row.photoId}
                              onUnavailable={() => {
                                /* Unavailable label is enough; long-press still deletes. */
                              }}
                              style={styles.pairThumb}
                            />
                          )}
                        </View>
                        {busyId === row.photoId ? (
                          <View style={styles.pairBusy}>
                            <Txt variant="quiet" tone="primary">
                              …
                            </Txt>
                          </View>
                        ) : null}
                      </View>
                      {paired || row.waveId ? (
                        <Txt tone="secondary" style={styles.pairOpen}>
                          Open
                        </Txt>
                      ) : canMatchAgain ? (
                        <Txt tone="secondary" style={styles.pairOpen}>
                          Match again
                        </Txt>
                      ) : null}
                    </Pressable>
                  );
                })}
              </View>
              <Txt variant="quiet" tone="secondary" style={styles.hint}>
                Tap Match again to rematch, or Open for a Wave. Long press to
                delete.
              </Txt>
            </>
          );
        })()}

        <Txt variant="heading" style={styles.section}>
          Your Waves
        </Txt>
        <Txt tone="secondary" style={styles.wavesMade}>
          {WAVES_MADE_LABEL}: {wavesMadeCount}
        </Txt>
        {realWaves.length === 0 ? (
          <Txt tone="secondary" style={styles.empty}>
            When a Ripple finds a match, the pair lives here.
          </Txt>
        ) : (
          <View style={styles.pairList}>
            {realWaves.map((wave) => (
              <Pressable
                key={wave.id}
                onPress={() => router.push({ pathname: "/wave/[id]", params: { id: wave.id } })}
                accessibilityRole="button"
                accessibilityLabel="Open Wave pair"
                style={styles.pairRow}
              >
                <View style={styles.pairThumbs}>
                  <Photo
                    uri={wave.mine.uri}
                    ownPhotoId={wave.mine.photoId}
                    style={styles.pairThumb}
                  />
                  <Photo uri={wave.theirs.uri} style={styles.pairThumb} />
                </View>
                <Txt tone="secondary" style={styles.pairOpen}>
                  Open
                </Txt>
              </Pressable>
            ))}
          </View>
        )}
      </Frost>

      <Frost kind="card" style={styles.card} contentStyle={styles.cardPad}>
        <Pressable
          onPress={() => router.push("/change-country")}
          accessibilityRole="button"
          accessibilityLabel="Change country"
          style={styles.row}
        >
          <View style={styles.fill}>
            <Txt variant="quiet" tone="secondary">
              Country
            </Txt>
            <Txt>
              {flagFor(countryCode)} {nameFor(countryCode) ?? "Choose"}
            </Txt>
          </View>
          <Txt tone="secondary">Change</Txt>
        </Pressable>

        <Pressable
          onPress={() => router.push("/how-it-works")}
          accessibilityRole="button"
          style={styles.row}
        >
          <Txt>How it works</Txt>
        </Pressable>

        <View style={styles.row}>
          <View style={styles.fill}>
            <Txt variant="quiet" tone="secondary">
              Notifications
            </Txt>
            <Txt>{notificationsLabel()}</Txt>
          </View>
          <Button
            kind="quiet"
            label={notifBusy ? "…" : inAppOn ? "Turn off" : "Turn on"}
            busy={notifBusy}
            onPress={() => void setNotifications(!inAppOn)}
          />
        </View>

        {__DEV__ || samplesAvailable ? <LocationDiagAccountRow /> : null}

        {/* Expo Go cannot receive remote push — local schedule tests tap → reveal. */}
        <View style={styles.row}>
          <View style={styles.fill}>
            <Txt variant="quiet" tone="secondary">
              Preview Wave tap
            </Txt>
            <Txt>
              {remotePushUnavailable
                ? "Local notification (Expo Go)"
                : "Local notification (test routing)"}
            </Txt>
          </View>
          <Button
            kind="quiet"
            label={testPushBusy ? "…" : "Try"}
            busy={testPushBusy}
            onPress={() => {
              if (!inAppOn) {
                Alert.alert("Notifications are Off", "Turn them on in Account first.");
                return;
              }
              const sample = waves[0];
              if (!sample) {
                Alert.alert(
                  "No Wave yet",
                  "Open or form a Wave first, then try again so the tap has somewhere to go.",
                );
                return;
              }
              setTestPushBusy(true);
              void scheduleLocalWaveNotification({
                waveId: sample.id,
                delaySeconds: 3,
                allowed: inAppOn,
              })
                .then((id) => {
                  if (!id) {
                    Alert.alert(
                      "Couldn't schedule",
                      "Allow notifications for SameWave, then try again.",
                    );
                    return;
                  }
                  Alert.alert(
                    "Notification in ~3s",
                    "Background the app (or stay here), then tap the notification to open the Wave reveal.",
                  );
                })
                .finally(() => setTestPushBusy(false));
            }}
          />
        </View>

        <View style={styles.legal}>
          <Button
            kind="quiet"
            label="Privacy"
            onPress={() => void ExpoLinking.openURL(apiOrigin() + LEGAL_LINKS.privacy)}
          />
          <Button
            kind="quiet"
            label="Terms"
            onPress={() => void ExpoLinking.openURL(apiOrigin() + LEGAL_LINKS.terms)}
          />
          <Button
            kind="quiet"
            label="Data deletion"
            onPress={() => void ExpoLinking.openURL(apiOrigin() + LEGAL_LINKS.deletion)}
          />
        </View>

        <MusicCreditsExpand />
        <Txt variant="quiet" tone="secondary" center>
          {appVersionLabel()}
        </Txt>
        <Txt variant="quiet" tone="secondary" center style={styles.copyright}>
          © 2026 SameWave Studios. All rights reserved.
        </Txt>

        <Button
          kind="soft"
          label="Sign out"
          onPress={() => void session.signOut()}
          style={styles.signOut}
        />
        <Button
          kind="quiet"
          label={deleteBusy ? "Deleting…" : "Delete account"}
          onPress={onDeleteAccount}
          disabled={deleteBusy}
          style={styles.deleteAccount}
        />
      </Frost>
    </Screen>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  card: { marginBottom: space.md },
  cardPad: { paddingHorizontal: space.lg, paddingVertical: space.lg },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    marginTop: space.md,
    paddingVertical: space.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  sectionFirst: { marginTop: space.lg },
  section: { marginTop: space.xl },
  wavesMade: { marginTop: space.sm },
  empty: { marginTop: space.md },
  pairList: { marginTop: space.md, gap: space.sm },
  pairRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    paddingVertical: space.sm,
  },
  pairThumbsWrap: { position: "relative" },
  pairThumbs: { flexDirection: "row", gap: space.xs },
  pairThumb: {
    width: 56,
    height: 56,
    borderRadius: radius.sm,
    overflow: "hidden",
    backgroundColor: colors.surface,
  },
  pairOpen: { marginLeft: "auto" },
  pairBusy: {
    ...StyleSheet.absoluteFill,
    borderRadius: radius.sm,
    backgroundColor: colors.scrim,
    alignItems: "center",
    justifyContent: "center",
  },
  hint: { marginTop: space.sm },
  legal: {
    marginTop: space.xl,
    flexDirection: "row",
    justifyContent: "center",
    flexWrap: "wrap",
    gap: space.sm,
  },
  copyright: { marginTop: space.sm },
  signOut: { marginTop: space.xl, marginBottom: space.sm },
  deleteAccount: { marginBottom: space.lg },
});
