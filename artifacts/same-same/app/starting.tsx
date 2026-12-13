import React from "react";
import { StyleSheet, View } from "react-native";

import { LaunchSplash } from "@/components/LaunchSplash";
import { postSignInBootstrapPending } from "@/core/postSignInBootstrap";
import { useAppState } from "@/state/AppState";
import { useSession } from "@/state/session";
import { colors } from "@/theme";

/**
 * Signed-in gate while AppState boot runs. Visual polish lives in
 * PostSignInBootstrapOverlay; this route keeps the stack background non-white.
 */
export default function StartingScreen() {
  const session = useSession();
  const { ready, country, boot } = useAppState();
  const signedIn = session.status === "signedIn";
  const overlayOwnsUi = postSignInBootstrapPending({
    signedIn,
    ready,
    country,
    boot,
  });

  if (overlayOwnsUi) {
    return <View style={styles.fill} />;
  }

  return (
    <View style={styles.fill}>
      <LaunchSplash playSound={false} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
    backgroundColor: colors.background,
  },
});