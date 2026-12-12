import { usePathname, useRouter, useSegments } from "expo-router";
import React, { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";

import { Waiting } from "@/components/Waiting";
import { signedInGatePath, signedInOnCorrectGate } from "@/core/authGate";
import { isAuthPublicPath, isBlockedInAppPath, isInAppSegmentLeaf } from "@/core/gateRoutes";
import { previewDiagEnabled } from "@/core/previewBuild";
import { uiShotsBuildEnabled } from "@/core/uiShots";
import { useAppState } from "@/state/AppState";
import { useSession } from "@/state/session";

const SHOW_AFTER_MS = 600;
const GATE_ESCAPE_MS = 10_000;

/**
 * Stack.Protected can paint the lake scene with an empty Frost card when the
 * restored route does not match the active gate (e.g. `/country` while country
 * is still `checking`, or `/home` behind `inApp`).
 */
export function GateStuckOverlay() {
  const session = useSession();
  const { ready, country, retryBoot } = useAppState();
  const pathname = usePathname();
  const segments = useSegments();
  const router = useRouter();
  const [visible, setVisible] = useState(false);
  const [escape, setEscape] = useState(false);

  const signedIn = session.status === "signedIn";
  const leaf = segments[segments.length - 1];
  const leafStr = typeof leaf === "string" ? leaf : "";
  const onBlocked = isBlockedInAppPath(pathname ?? "");
  const onGateish =
    onBlocked ||
    isAuthPublicPath(pathname ?? "") ||
    isInAppSegmentLeaf(leafStr || null);

  const onCorrectGate =
    signedIn &&
    signedInOnCorrectGate({
      ready,
      country,
      pathname: pathname ?? "",
      leaf: leafStr || null,
    });

  const shouldCover =
    !uiShotsBuildEnabled() &&
    signedIn &&
    onGateish &&
    !onCorrectGate &&
    session.status !== "unavailable" &&
    !(session.status === "loading" && session.wakingServer);

  useEffect(() => {
    if (!shouldCover) {
      setVisible(false);
      setEscape(false);
      return;
    }
    const showTimer = setTimeout(() => setVisible(true), SHOW_AFTER_MS);
    const escapeTimer = setTimeout(() => setEscape(true), GATE_ESCAPE_MS);
    return () => {
      clearTimeout(showTimer);
      clearTimeout(escapeTimer);
    };
  }, [shouldCover, pathname, session.status, ready, country, leafStr]);

  if (!visible) return null;

  const target = signedInGatePath({ ready, country });
  const message =
    country === "checking" || !ready
      ? "Loading your account…"
      : country === "needed"
        ? "Choose your country…"
        : "Finishing setup…";

  const goSignIn = () => {
    void session.signOut().finally(() => {
      router.replace("/sign-in");
    });
  };

  const tryGate = () => {
    retryBoot();
    router.replace(target);
  };

  return (
    <View style={styles.layer} accessibilityViewIsModal>
      <Waiting
        message={message}
        detail={
          previewDiagEnabled()
            ? `Stuck on ${pathname || "/"}; gate wants ${target}. Tap Try again or Go to sign in.`
            : "If this lingers, try again or go to sign in."
        }
        showPreviewDiag
        onRetry={tryGate}
        gateEscapeAfterMs={GATE_ESCAPE_MS}
        gateEscapeReady={escape}
        onGateEscape={goSignIn}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  layer: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 200,
  },
});