import {
  Inter_300Light,
  Inter_400Regular,
  Inter_500Medium,
  Inter_700Bold,
  useFonts,
} from "@expo-google-fonts/inter";
import { Stack, useRouter, useSegments } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import * as SystemUI from "expo-system-ui";
import React, { useContext, useEffect, useRef, useState } from "react";
import { AppState, LogBox, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ErrorBoundary } from "@/components/ErrorBoundary";
import { LaunchSplash } from "@/components/LaunchSplash";
import { PushDeniedNudgeModal } from "@/components/PushDeniedNudgeModal";
import { Waiting } from "@/components/Waiting";
import { bootFeatures } from "@/core/features";
import {
  fetchPresetCatalog,
  hydratePresetCatalogFromCache,
} from "@/core/presetCatalogClient";
import {
  launchSplashLimitRemainingMs,
  launchSplashMinRemainingMs,
  markLaunchSplashUiConsumed,
  noteLaunchSplashStarted,
  peekLaunchSplashUiConsumed,
} from "@/core/launchSplashSession";
import { uiShotsBuildEnabled } from "@/core/uiShots";
import { findWaveByPhotos } from "@/core/waves";
import { prepareEffects, stopWaveSwoosh } from "@/device/sound";
import { AppStateProvider, useAppState } from "@/state/AppState";
import { SplashReadyContext } from "@/state/SplashReady";
import { SessionProvider, useSession } from "@/state/session";
import { colors, motion } from "@/theme";

/**
 * Expo Router + Stack.Protected briefly emits ROUTE_NAMES_CHANGED when the
 * signed-in tab set mounts. Harmless, but LogBox overlays block taps in Expo Go.
 */
LogBox.ignoreLogs([
  "ROUTE_NAMES_CHANGED",
  "Linking did not produce an initial navigation state",
  "Received `false` for a non-boolean attribute",
  "Received 'false' for a non-boolean attribute",
]);
if (typeof console !== "undefined" && typeof console.error === "function") {
  const originalError = console.error.bind(console);
  console.error = (...args: unknown[]) => {
    const text = args.map((a) => (typeof a === "string" ? a : "")).join(" ");
    if (text.includes("ROUTE_NAMES_CHANGED")) return;
    if (text.includes("Linking did not produce an initial navigation state")) return;
    if (text.includes("non-boolean attribute")) return;
    originalError(...args);
  };
}

/** The splash never stays up longer than this, whatever else is still loading. */
const SPLASH_LIMIT_MS = 4000;
/** Let the launch swoosh settle a little before dismissing when fonts are ready. */
const SPLASH_MIN_MS = 1600;
/** Extra beat after splash so launch swoosh and reveal swoosh do not overlap. */
const REVEAL_AFTER_SPLASH_MS = 400;
const FONT_WAIT_MS = 3000;

SplashScreen.preventAutoHideAsync().catch(() => undefined);

/** Opens the Wave a tapped / foreground notification was about. */
function OpenWaveFromPush() {
  const router = useRouter();
  const { pushTarget, clearPushTarget, waves, sync, shouldRevealWave } = useAppState();

  useEffect(() => {
    if (!pushTarget) return;

    // Ripple-arrival push → Make a wave section (not the mutual splash).
    if (pushTarget.pendingInbox) {
      clearPushTarget();
      router.push("/(tabs)/waves");
      return;
    }

    if (pushTarget.waveId) {
      const id = pushTarget.waveId;
      const reveal = Boolean(pushTarget.reveal) && shouldRevealWave(id);
      clearPushTarget();
      router.push({
        pathname: "/wave/[id]",
        params: {
          id,
          ...(reveal ? { reveal: "1" } : {}),
        },
      });
      return;
    }

    const wave =
      pushTarget.photoA && pushTarget.photoB
        ? findWaveByPhotos(waves, pushTarget.photoA, pushTarget.photoB)
        : null;
    if (wave) {
      const reveal = Boolean(pushTarget.reveal) && shouldRevealWave(wave.id);
      clearPushTarget();
      router.push({
        pathname: "/wave/[id]",
        params: {
          id: wave.id,
          ...(reveal ? { reveal: "1" } : {}),
        },
      });
    } else if (sync !== "syncing") {
      clearPushTarget();
    }
  }, [pushTarget, waves, sync, clearPushTarget, router, shouldRevealWave]);

  return null;
}

/** Settings nudge when OS notification permission is denied (rate-limited). */
function PushDeniedNudgeHost() {
  const { pushDeniedNudgeVisible, dismissPushDeniedNudge } = useAppState();
  return (
    <PushDeniedNudgeModal
      visible={pushDeniedNudgeVisible}
      onOpenSettings={() => void dismissPushDeniedNudge("open-settings")}
      onNotNow={() => void dismissPushDeniedNudge("not-now")}
    />
  );
}

/**
 * Backup for missing push: on launch / foreground, if a mutual Wave has not
 * been revealed yet, open the full-screen ceremony once (after splash).
 */
function WaveArrivalHost() {
  const router = useRouter();
  const segments = useSegments();
  const splashReady = useContext(SplashReadyContext);
  const { unrevealedWaves, syncNow } = useAppState();
  const wave = unrevealedWaves[0] ?? null;
  const opened = useRef<string | null>(null);
  const root = segments[0];
  const busy =
    root === "wave" ||
    root === "capture" ||
    root === "compose" ||
    root === "match" ||
    root === "echo-pair";

  // Refresh Waves when returning to the foreground (backup if push was missed).
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") void syncNow({ force: true });
    });
    return () => sub.remove();
  }, [syncNow]);

  useEffect(() => {
    if (!splashReady || !wave || busy) return;
    if (opened.current === wave.id) return;
    opened.current = wave.id;
    const timer = setTimeout(() => {
      router.push({
        pathname: "/wave/[id]",
        params: { id: wave.id, reveal: "1" },
      });
    }, REVEAL_AFTER_SPLASH_MS);
    return () => clearTimeout(timer);
  }, [splashReady, wave, busy, router]);

  return null;
}

function Routes() {
  const session = useSession();
  const app = useAppState();

  if (session.status === "unavailable") {
    return (
      <Waiting
        message="Can't reach SameWave"
        detail="Check your connection and try again."
        onRetry={session.retry}
      />
    );
  }
  if (session.status === "loading") {
    return session.slow ? (
      <Waiting
        message="Still connecting…"
        detail="This can take a moment on a slow connection."
        onRetry={session.retry}
      />
    ) : (
      <Waiting />
    );
  }

  // Compile-time gated (__DEV__ && EXPO_PUBLIC_UI_SHOTS) — never hot in production.
  const uiShots = uiShotsBuildEnabled();
  const signedIn = session.status === "signedIn";
  const starting = !uiShots && signedIn && (!app.ready || app.country === "checking");
  // UI shot builds treat the preview account as fully in-app so shot routes render.
  const inApp =
    uiShots || (signedIn && !starting && app.country === "known");
  const choosingCountry = !uiShots && signedIn && !starting && !inApp;
  return (
    <>
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background },
          animation: "fade",
          animationDuration: motion.fadeQuick,
        }}
      >
        <Stack.Protected guard={inApp}>
          <Stack.Screen name="index" />
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="capture" />
          <Stack.Screen name="compose" />
          <Stack.Screen
            name="match"
            options={{ contentStyle: { backgroundColor: "#000000" } }}
          />
          <Stack.Screen name="wave/[id]" />
          <Stack.Screen name="account" />
          <Stack.Screen name="topic-review" />
          <Stack.Screen name="change-country" />
          <Stack.Screen name="echo-pair" />
        </Stack.Protected>
        <Stack.Protected guard={starting}>
          <Stack.Screen name="starting" />
        </Stack.Protected>
        <Stack.Protected guard={choosingCountry}>
          <Stack.Screen name="country" />
        </Stack.Protected>
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="sign-in" />
        </Stack.Protected>
        {/* OAuth return path — must stay outside Protected so deep links resolve. */}
        <Stack.Screen name="callback" />
        <Stack.Screen name="how-it-works" />
        {/* Preview-only UI shot routes (TEST_PHOTOS / UI_SHOTS builds). */}
        <Stack.Screen name="ripple-mark-shot" />
        <Stack.Screen name="match-blur-shot" />
        <Stack.Screen name="waves-list-shot" />
        <Stack.Screen name="wave-sheet-shot" />
        <Stack.Screen name="picker-collapse-shot" />
        {/* __DEV__ / preview location authenticity diagnostic (stubbed in prod). */}
        <Stack.Screen name="location-diag" />
        <Stack.Screen name="+not-found" />
      </Stack>
      {inApp ? (
        <>
          <OpenWaveFromPush />
          <WaveArrivalHost />
          <PushDeniedNudgeHost />
        </>
      ) : null}
    </>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Inter_300Light,
    Inter_400Regular,
    Inter_500Medium,
    Inter_700Bold,
  });
  const [fontWaitOver, setFontWaitOver] = useState(false);
  const [minSplashDone, setMinSplashDone] = useState(() => peekLaunchSplashUiConsumed());
  const [splashForcedOff, setSplashForcedOff] = useState(() => peekLaunchSplashUiConsumed());
  const [overlayReady, setOverlayReady] = useState(false);
  const fontsReady = fontsLoaded || fontError !== null || fontWaitOver;
  // Session gate wins: after the first dismiss, remounts skip the overlay.
  const splashDone =
    peekLaunchSplashUiConsumed() || splashForcedOff || (fontsReady && minSplashDone);

  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(colors.background).catch(() => undefined);
    prepareEffects();
    // Remote flags (e.g. FEATURE_RECORD_SOUND) — fail closed if the endpoint is missing.
    void bootFeatures();
    // Extra Topics/Feelings — cache first, then network (built-ins always kept).
    void hydratePresetCatalogFromCache().then(() => fetchPresetCatalog());
    // Splash already finished this JS session — skip timers and overlay.
    if (peekLaunchSplashUiConsumed()) {
      setFontWaitOver(true);
      setMinSplashDone(true);
      setSplashForcedOff(true);
      return;
    }
    // Remount mid-splash: reuse the same start clock so min/limit do not reset.
    noteLaunchSplashStarted();
    const minLeft = launchSplashMinRemainingMs(SPLASH_MIN_MS);
    const limitLeft = launchSplashLimitRemainingMs(SPLASH_LIMIT_MS);
    if (limitLeft === 0) {
      markLaunchSplashUiConsumed();
      setFontWaitOver(true);
      setMinSplashDone(true);
      setSplashForcedOff(true);
      return;
    }
    const fontTimer = setTimeout(() => setFontWaitOver(true), FONT_WAIT_MS);
    const minTimer = setTimeout(() => setMinSplashDone(true), minLeft);
    const splashTimer = setTimeout(() => setSplashForcedOff(true), limitLeft);
    return () => {
      clearTimeout(fontTimer);
      clearTimeout(minTimer);
      clearTimeout(splashTimer);
    };
  }, []);

  useEffect(() => {
    if (!overlayReady) return;
    SplashScreen.hideAsync().catch(() => undefined);
  }, [overlayReady]);

  useEffect(() => {
    if (!splashDone) return;
    markLaunchSplashUiConsumed();
    stopWaveSwoosh();
  }, [splashDone]);

  return (
    <SafeAreaProvider style={{ backgroundColor: colors.background }}>
      <StatusBar style="dark" />
      <ErrorBoundary>
        <SplashReadyContext.Provider value={splashDone}>
          {fontsReady ? (
            <SessionProvider>
              <AppStateProvider>
                <Routes />
              </AppStateProvider>
            </SessionProvider>
          ) : (
            <View style={{ flex: 1, backgroundColor: colors.background }} />
          )}
          {!splashDone ? (
            <LaunchSplash playSound onLayoutReady={() => setOverlayReady(true)} />
          ) : null}
        </SplashReadyContext.Provider>
      </ErrorBoundary>
    </SafeAreaProvider>
  );
}
