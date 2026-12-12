import {
  Inter_300Light,
  Inter_400Regular,
  Inter_500Medium,
  Inter_700Bold,
  useFonts,
} from "@expo-google-fonts/inter";
import { Stack, useRouter } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import * as SystemUI from "expo-system-ui";
import React, { useEffect, useState } from "react";
import { LogBox, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { GateRedirect } from "@/components/GateRedirect";
import { GateStuckOverlay } from "@/components/GateStuckOverlay";
import { LaunchAuthResolve } from "@/components/LaunchAuthResolve";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { LaunchSplash } from "@/components/LaunchSplash";
import { PhotoLocationRationaleHost } from "@/components/PhotoLocationRationaleHost";
import { PushDeniedNudgeModal } from "@/components/PushDeniedNudgeModal";
import { RippleRemovedNoticeBanner } from "@/components/RippleRemovedNoticeBanner";
import { UpdateBanner } from "@/components/UpdateBanner";
import { PreviewGateDiagCaption } from "@/components/PreviewGateDiag";
import { Waiting } from "@/components/Waiting";
import { previewDiagEnabled } from "@/core/previewBuild";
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
const FONT_WAIT_MS = 3000;

SplashScreen.preventAutoHideAsync().catch(() => undefined);

/**
 * Notification tap → Waves tab. New caught Waves are discovered via the tab
 * dot / list — never auto-open the full-screen ceremony on launch or resume.
 */
function OpenWaveFromPush() {
  const router = useRouter();
  const { pushTarget, clearPushTarget } = useAppState();

  useEffect(() => {
    if (!pushTarget) return;
    clearPushTarget();
    router.push("/(tabs)/waves");
  }, [pushTarget, clearPushTarget, router]);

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

function Routes() {
  const session = useSession();
  const app = useAppState();

  if (session.status === "unavailable") {
    return (
      <Waiting
        message="Can't reach SameWave"
        detail="Check your connection and try again."
        onRetry={session.retry}
        showPreviewDiag={previewDiagEnabled()}
      />
    );
  }
  // Only block the whole navigator while clerk-config retries without a baked key.
  // Clerk `loading` must still mount sign-in / callback for OAuth and email code.
  if (session.status === "loading" && session.wakingServer) {
    return (
      <Waiting
        message="Waking SameWave's server…"
        detail="The hosted API can take up to a minute to start after it has been idle. Hang on, or tap Try again."
        onRetry={session.retry}
        showPreviewDiag={previewDiagEnabled()}
      />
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
      <LaunchAuthResolve />
      <GateRedirect />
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
          <PushDeniedNudgeHost />
          <PhotoLocationRationaleHost />
        </>
      ) : null}
      <GateStuckOverlay />
      {previewDiagEnabled() ? <PreviewGateDiagCaption bottom /> : null}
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
                <View style={{ flex: 1 }}>
                  <Routes />
                  {/* Non-blocking; can show before sign-in. Above Stack. */}
                  <UpdateBanner />
                  <RippleRemovedNoticeBanner />
                </View>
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
