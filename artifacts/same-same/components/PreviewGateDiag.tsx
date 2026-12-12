import { usePathname } from "expo-router";
import React, { useMemo } from "react";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { previewBundleCommitLabel, previewDiagEnabled } from "@/core/previewBuild";
import { peekPreviewApiDiag } from "@/core/previewDiag";
import { Txt } from "@/components/Txt";
import { useAppState } from "@/state/AppState";
import { useSession } from "@/state/session";
import { colors, space } from "@/theme";

function easUpdateSnapshot(): { updateId: string; channel: string } {
  try {
    // Lazy load — a top-level import can break OTA startup if the native module
    // is not ready yet when Hermes evaluates the route tree.
    const Updates = require("expo-updates") as typeof import("expo-updates");
    return {
      updateId: Updates.updateId ? String(Updates.updateId).slice(0, 8) : "embedded",
      channel: Updates.channel ? String(Updates.channel) : "?",
    };
  } catch {
    return { updateId: "embedded", channel: "?" };
  }
}

/** One-line preview snapshot for Chris when launch is stuck on the lake scene. */
export function usePreviewGateDiagLine(): string | null {
  const session = useSession();
  const { ready, country } = useAppState();
  const pathname = usePathname();

  return useMemo(() => {
    if (!previewDiagEnabled()) return null;
    const api = peekPreviewApiDiag();
    const apiBit = api ? `${api.method} ${api.path} → ${api.status}` : "api: (none yet)";
    const { updateId, channel } = easUpdateSnapshot();
    return [
      `commit ${previewBundleCommitLabel()}`,
      `upd ${updateId} ${channel}`,
      `sess ${session.status}`,
      session.wakingServer ? "wake" : session.slow ? "slow" : "",
      `boot r=${ready ? 1 : 0} c=${country}`,
      `path ${pathname || "/"}`,
      apiBit,
    ]
      .filter(Boolean)
      .join(" · ");
  }, [session.status, session.wakingServer, session.slow, ready, country, pathname]);
}

/** Floating caption; does not block taps except where Waiting draws its own card. */
export function PreviewGateDiagCaption({ bottom }: { bottom?: boolean }) {
  const insets = useSafeAreaInsets();
  const line = usePreviewGateDiagLine();
  if (!line) return null;

  return (
    <View
      pointerEvents="none"
      style={[
        styles.wrap,
        bottom
          ? { bottom: insets.bottom + space.sm }
          : { top: insets.top + space.xs },
      ]}
    >
      <Txt variant="quiet" tone="secondary" style={styles.text}>
        {line}
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: "absolute",
    left: space.sm,
    right: space.sm,
    zIndex: 90,
    backgroundColor: "rgba(243, 239, 228, 0.85)",
    borderRadius: 6,
    paddingHorizontal: space.sm,
    paddingVertical: 4,
  },
  text: {
    fontSize: 10,
    lineHeight: 13,
    color: colors.ink,
  },
});