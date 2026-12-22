/**
 * Post-send confirmation — the only waiting chrome after Upload / Offer.
 * Two buttons everywhere; never the old Home "Send another" single CTA.
 */
import React from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";

import { Button } from "@/components/Button";
import { Frost } from "@/components/Frost";
import { RippleRings } from "@/components/RippleRings";
import { Txt } from "@/components/Txt";
import { homeWaitingCopy } from "@/core/homeWaiting";
import { RIPPLE_SENT_HOME_LABEL } from "@/core/rippleAutoReturn";
import { font, space } from "@/theme";

type Props = {
  onUploadNewMoment?: () => void;
  onSendMoreRipples?: () => void;
  /** Build 90: leave Matching for Home and cancel the auto-return timer. */
  onHome?: () => void;
  style?: StyleProp<ViewStyle>;
};

export function RippleSentSplash({
  onUploadNewMoment,
  onSendMoreRipples,
  onHome,
  style,
}: Props) {
  const copy = homeWaitingCopy({ rippleOffered: true });
  return (
    <View
      style={[styles.body, style]}
      accessibilityLabel="Your Ripple is out there"
    >
      <Frost kind="card" style={styles.card} contentStyle={styles.pad}>
        <RippleRings size={160} />
        <Txt variant="title" center style={styles.title}>
          {copy.title}
        </Txt>
        <Txt tone="secondary" center style={styles.tagline}>
          {copy.tagline}
        </Txt>
        {copy.caption ? (
          <Txt variant="quiet" tone="quiet" center style={styles.caption}>
            {copy.caption}
          </Txt>
        ) : null}
      </Frost>
      <Frost kind="card" style={styles.actions} contentStyle={styles.actionsPad}>
        {onHome ? (
          <Button
            kind="main"
            label={RIPPLE_SENT_HOME_LABEL}
            onPress={onHome}
            accessibilityHint="Cancels the return to Matching and goes Home"
          />
        ) : (
          <>
            <Button
              kind="soft"
              label="Upload a new moment"
              onPress={() => onUploadNewMoment?.()}
              accessibilityHint="Clears this confirmation so you can upload a new moment"
            />
            <Button
              kind="soft"
              label="Send more ripples"
              onPress={() => onSendMoreRipples?.()}
              accessibilityHint="Opens matching so you can send more Ripples"
              style={styles.secondBtn}
            />
          </>
        )}
      </Frost>
    </View>
  );
}

const styles = StyleSheet.create({
  body: {
    flex: 1,
    justifyContent: "center",
    paddingHorizontal: space.lg,
    gap: space.md,
  },
  card: { width: "100%" },
  pad: {
    alignItems: "center",
    paddingVertical: space.xl,
    paddingHorizontal: space.lg,
    gap: space.sm,
  },
  title: { marginTop: space.md, fontFamily: font.bold },
  tagline: { marginTop: space.xs, maxWidth: 300 },
  caption: { marginTop: space.sm },
  actions: { width: "100%" },
  actionsPad: {
    paddingVertical: space.md,
    paddingHorizontal: space.lg,
    gap: space.sm,
  },
  secondBtn: { marginTop: space.xs },
});
