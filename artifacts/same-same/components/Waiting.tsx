import React from "react";
import { StyleSheet, View } from "react-native";

import { BrandMark } from "@/components/BrandMark";
import { Button } from "@/components/Button";
import { Frost } from "@/components/Frost";
import { RippleRings } from "@/components/RippleRings";
import { Screen } from "@/components/Screen";
import { Txt } from "@/components/Txt";
import { sceneFor } from "@/data/scenes";
import { space } from "@/theme";

interface Props {
  /** Shown when waiting has gone on long enough to deserve a word. */
  message?: string | null;
  detail?: string | null;
  onRetry?: () => void;
  onSignOut?: () => void;
  /** Show the SameWave mark instead of (or above) the rings. */
  brand?: boolean;
  /** After this many ms, show a hard jump to sign-in (preview escape hatch). */
  gateEscapeAfterMs?: number;
  gateEscapeReady?: boolean;
  onGateEscape?: () => void;
}

/** Soft Style 3 scene with a frosted waiting card. */
export function Waiting({
  message,
  detail,
  onRetry,
  onSignOut,
  brand,
  gateEscapeAfterMs: _gateEscapeAfterMs,
  gateEscapeReady,
  onGateEscape,
}: Props) {
  return (
    <Screen center scene={sceneFor.starting}>
      <Frost kind="card" style={styles.card} contentStyle={styles.pad}>
        {brand ? <BrandMark size={88} /> : <RippleRings size={200} />}
        <View style={styles.words}>
          {message ? (
            <Txt variant="heading" center>
              {message}
            </Txt>
          ) : null}
          {detail ? (
            <Txt tone="secondary" center style={styles.detail}>
              {detail}
            </Txt>
          ) : null}
          {onRetry ? (
            <Button kind="soft" label="Try again" onPress={onRetry} style={styles.retry} />
          ) : null}
          {gateEscapeReady && onGateEscape ? (
            <Button
              kind="soft"
              label="Go to sign in"
              onPress={onGateEscape}
              style={styles.retry}
            />
          ) : null}
          {onSignOut ? (
            <Button kind="quiet" label="Sign out" onPress={onSignOut} style={styles.signOut} />
          ) : null}
        </View>
      </Frost>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { alignSelf: "stretch", maxWidth: 400 },
  pad: {
    alignItems: "center",
    paddingHorizontal: space.lg,
    paddingVertical: space.xl,
  },
  words: { minHeight: 120, marginTop: space.lg, alignItems: "center", alignSelf: "stretch" },
  detail: { marginTop: space.sm },
  retry: { marginTop: space.lg, alignSelf: "center", minWidth: 200 },
  signOut: { marginTop: space.sm, alignSelf: "center" },
});
