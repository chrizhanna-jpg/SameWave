import { useUser } from "@clerk/expo";
import * as ExpoLinking from "expo-linking";
import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useEffect, useState } from "react";
import {
  Alert,
  AppState,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from "react-native";

import { accountListStyles as listStyles } from "@/components/account/styles";
import { Button } from "@/components/Button";
import { Frost } from "@/components/Frost";
import { Header } from "@/components/Header";
import { MusicCreditsExpand } from "@/components/MusicCreditsExpand";
import { OpenSettingsButton } from "@/components/OpenSettingsButton";
import { Screen } from "@/components/Screen";
import { Txt } from "@/components/Txt";
import { appVersionLabel, LEGAL_LINKS, apiOrigin } from "@/config/env";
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
  photoLocationAccountAllowed,
  photoLocationAccountRowVisible,
  photoLocationAccountValueLabel,
  PHOTO_LOCATION_ACCOUNT_LABEL,
  PHOTO_LOCATION_FIX_LABEL,
  type PhotoLocationPermissionSnapshot,
} from "@/core/photoLocationPermission";
import {
  readNotificationsEnabled,
  writeNotificationsEnabled,
} from "@/device/notificationPrefs";
import { readPhotoLocationPermissionSnapshot } from "@/device/photoLocationStatus";
import { testPhotosBuildEnabled } from "@/core/testPhotos";
import { uiShotsBuildEnabled } from "@/core/uiShots";
import {
  ACCOUNT_WAVES_CREATED_MENU_SUBTITLE,
  ACCOUNT_WAVES_OTHERS_SENT_TITLE,
  ACCOUNT_WAVES_RECEIVED_MENU_SUBTITLE,
  ACCOUNT_WAVES_YOU_CREATED_TITLE,
} from "@/core/accountLists";
import { useAppState } from "@/state/AppState";
import { useSession } from "@/state/session";
import { colors, space } from "@/theme";

/** Chris-approved confirm copy (29 Nov) before DELETE /api/users/me. */
export const DELETE_ACCOUNT_CONFIRM_TITLE = "Delete your SameWave account?";
export const DELETE_ACCOUNT_CONFIRM_BODY =
  "This permanently deletes your photos, Waves, and sign-in. This can't be undone.";
export const DELETE_ACCOUNT_CONFIRM_CANCEL = "Cancel";
export const DELETE_ACCOUNT_CONFIRM_CONFIRM = "Delete forever";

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

/** Quiet place for country, library links, notifications, legal, and sign out. */
function signedInEmailLabel(userLoaded: boolean, email: string | null | undefined): string {
  if (!userLoaded) return "Signed in as …";
  if (email?.trim()) return `Signed in as ${email.trim()}`;
  return "Signed in";
}

export default function AccountScreen() {
  const router = useRouter();
  const session = useSession();
  const { user, isLoaded: clerkUserLoaded } = useUser();
  const primaryEmail =
    !uiShotsBuildEnabled() && clerkUserLoaded
      ? (user?.primaryEmailAddress?.emailAddress ??
          user?.emailAddresses?.[0]?.emailAddress ??
          null)
      : null;
  const {
    countryCode,
    deleteAccount,
    askForPushes,
    shouldAskForPushes,
    backend,
    waves,
  } = useAppState();
  const [permission, setPermission] = useState<PushPermission | null>(null);
  const [inAppOn, setInAppOn] = useState(true);
  const [testPushBusy, setTestPushBusy] = useState(false);
  const [notifBusy, setNotifBusy] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [photoLocation, setPhotoLocation] =
    useState<PhotoLocationPermissionSnapshot | null>(null);
  const samplesAvailable = testPhotosBuildEnabled();
  const photoLocationPlatform =
    Platform.OS === "android"
      ? "android"
      : Platform.OS === "ios"
        ? "ios"
        : "web";

  const refreshPhotoLocationState = useCallback(async () => {
    if (!photoLocationAccountRowVisible(photoLocationPlatform)) {
      setPhotoLocation(null);
      return;
    }
    setPhotoLocation(await readPhotoLocationPermissionSnapshot());
  }, [photoLocationPlatform]);

  const refreshNotificationState = useCallback(async () => {
    const [perm, enabled] = await Promise.all([
      pushPermission(),
      readNotificationsEnabled(),
    ]);
    setPermission(perm);
    setInAppOn(enabled);
  }, []);

  useFocusEffect(
    useCallback(() => {
      void refreshNotificationState();
      void refreshPhotoLocationState();
    }, [refreshNotificationState, refreshPhotoLocationState]),
  );

  useEffect(() => {
    if (!photoLocationAccountRowVisible(photoLocationPlatform)) return undefined;
    const sub = AppState.addEventListener("change", (next) => {
      if (next === "active") void refreshPhotoLocationState();
    });
    return () => sub.remove();
  }, [photoLocationPlatform, refreshPhotoLocationState]);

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

        <Pressable
          onPress={() => router.push("/account-past-moments")}
          accessibilityRole="button"
          style={listStyles.menuRow}
        >
          <View style={listStyles.menuFill}>
            <Txt>Past moments</Txt>
            <Txt variant="quiet" tone="secondary">
              Your uploads
            </Txt>
          </View>
          <Txt tone="secondary">Open</Txt>
        </Pressable>

        <Pressable
          onPress={() => router.push("/account-your-ripples")}
          accessibilityRole="button"
          style={listStyles.menuRow}
        >
          <View style={listStyles.menuFill}>
            <Txt>Ripples you sent</Txt>
            <Txt variant="quiet" tone="secondary">
              Waiting for their Wave
            </Txt>
          </View>
          <Txt tone="secondary">Open</Txt>
        </Pressable>

        <Pressable
          onPress={() =>
            router.push({
              pathname: "/account-your-waves",
              params: { filter: "created" },
            })
          }
          accessibilityRole="button"
          style={listStyles.menuRow}
        >
          <View style={listStyles.menuFill}>
            <Txt>{ACCOUNT_WAVES_YOU_CREATED_TITLE}</Txt>
            <Txt variant="quiet" tone="secondary">
              {ACCOUNT_WAVES_CREATED_MENU_SUBTITLE}
            </Txt>
          </View>
          <Txt tone="secondary">Open</Txt>
        </Pressable>

        <Pressable
          onPress={() =>
            router.push({
              pathname: "/account-your-waves",
              params: { filter: "received" },
            })
          }
          accessibilityRole="button"
          style={listStyles.menuRow}
        >
          <View style={listStyles.menuFill}>
            <Txt>{ACCOUNT_WAVES_OTHERS_SENT_TITLE}</Txt>
            <Txt variant="quiet" tone="secondary">
              {ACCOUNT_WAVES_RECEIVED_MENU_SUBTITLE}
            </Txt>
          </View>
          <Txt tone="secondary">Open</Txt>
        </Pressable>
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

        {photoLocation && photoLocationAccountRowVisible(photoLocation.platform) ? (
          <View style={styles.row}>
            <View style={styles.fill}>
              <Txt variant="quiet" tone="secondary">
                {PHOTO_LOCATION_ACCOUNT_LABEL}
              </Txt>
              <Txt>{photoLocationAccountValueLabel(photoLocation)}</Txt>
            </View>
            {photoLocationAccountAllowed(photoLocation) ? null : (
              <OpenSettingsButton label={PHOTO_LOCATION_FIX_LABEL} />
            )}
          </View>
        ) : null}

        {__DEV__ || samplesAvailable ? <LocationDiagAccountRow /> : null}

        {__DEV__ || samplesAvailable ? (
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
        ) : null}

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
        {session.status === "signedIn" ? (
          <Txt variant="quiet" tone="secondary" center style={styles.signedInAs}>
            {signedInEmailLabel(clerkUserLoaded, primaryEmail)}
          </Txt>
        ) : null}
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
  legal: {
    marginTop: space.xl,
    flexDirection: "row",
    justifyContent: "center",
    flexWrap: "wrap",
    gap: space.sm,
  },
  copyright: { marginTop: space.sm },
  signedInAs: { marginTop: space.lg, marginBottom: space.xs },
  signOut: { marginTop: space.xl, marginBottom: space.sm },
  deleteAccount: { marginBottom: space.lg },
});