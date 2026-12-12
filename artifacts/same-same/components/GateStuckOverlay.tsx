import { usePathname, useRouter, useSegments } from "expo-router";
import React, { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";

import { Waiting } from "@/components/Waiting";
import { isBlockedInAppPath } from "@/core/gateRoutes";
import { previewDiagEnabled } from "@/core/previewBuild";
import { uiShotsBuildEnabled } from "@/core/uiShots";
import { useAppState } from "@/state/AppState";
import { useSession } from "@/state/session";

const SHOW_AFTER_MS = 600;
const GATE_ESCAPE_MS = 10_000;

/**
 * Stack.Protected can paint the lake scene with an empty Frost card when the
 * restored route is /home but guards block every screen. Cover that shell with
 * a labeled wait + preview diagnostics + a hard jump to sign-in.
 */
export function GateStuckOverlay() {
  const session = useSession();
  const { ready, country } = useAppState();
  const pathname = usePathname();
  const segments = useSegments();
  const router = useRouter();
  const [visible, setVisible] = useState(false);
  const [escape, setEscape] = useState(false);

  const signedIn = session.status === "signedIn";
  const inApp = signedIn && ready && country === "known";
  const onBlocked = isBlockedInAppPath(pathname);
  const leaf = segments[segments.length - 1];
  const leafStr = typeof leaf === "string" ? leaf : "";

  const shouldCover =
    !uiShotsBuildEnabled() &&
    onBlocked &&
    !inApp &&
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

  const message =
    session.status === "loading"
      ? "Connecting sign-in…"
      : signedIn
        ? "Finishing setup…"
        : "Opening sign-in…";

  const goSignIn = () => {
    void session.signOut().finally(() => {
      router.replace("/sign-in");
    });
  };

  return (
    <View style={styles.layer} accessibilityViewIsModal>
      <Waiting
        message={message}
        detail={
          previewDiagEnabled()
            ? `Route ${pathname || "/"} is behind a gate (${leafStr || "?"}) — use Go to sign in if this lingers.`
            : "If this lingers, use Go to sign in below."
        }
        showPreviewDiag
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