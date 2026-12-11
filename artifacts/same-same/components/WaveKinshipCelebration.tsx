import React, { useEffect, useMemo, useRef } from "react";
import { Animated, Easing, StyleSheet, View } from "react-native";

import { Txt } from "@/components/Txt";
import {
  kinshipSecondsBetweenLine,
  kinshipShowsBurst,
  type WaveKinship,
} from "@/core/waveKinship";
import { NATIVE_DRIVER } from "@/device/motion";
import { colors, motion, space } from "@/theme";

interface Props {
  /** True while the Wave splash wordmark is on screen. */
  active: boolean;
  reduced: boolean;
  kinship: WaveKinship;
}

/**
 * Lives inside the Wave splash box (under the "Wave" wordmark) while photos
 * stay blurred behind. Anticipation → ease-out scale → short green/blue motes
 * for stronger tiers; planet-only is typography only. No sound.
 */
export function WaveKinshipCelebration({ active, reduced, kinship }: Props) {
  const copy = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(0.92)).current;
  const particleVals = useMemo(
    () => [0, 1, 2, 3, 4, 5].map(() => new Animated.Value(0)),
    [],
  );
  const burst = kinshipShowsBurst(kinship);
  const secondsLine = kinshipSecondsBetweenLine(kinship);
  const particleCount =
    kinship.time === "minute" || kinship.time === "day"
      ? 6
      : kinship.time === "week"
        ? 4
        : burst
          ? 3
          : 0;

  useEffect(() => {
    if (!active) {
      copy.setValue(0);
      scale.setValue(0.92);
      particleVals.forEach((v) => v.setValue(0));
      return;
    }
    if (reduced) {
      copy.setValue(1);
      scale.setValue(1);
      particleVals.forEach((v) => v.setValue(0));
      return;
    }
    copy.setValue(0);
    scale.setValue(0.88);
    particleVals.forEach((v) => v.setValue(0));

    // Anticipation (~120ms) then ease-out-back-ish pop (<2s total with splash).
    const reveal = Animated.sequence([
      Animated.delay(90),
      Animated.parallel([
        Animated.timing(copy, {
          toValue: 1,
          duration: 420,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: NATIVE_DRIVER,
        }),
        Animated.timing(scale, {
          toValue: 1,
          duration: 520,
          easing: Easing.out(Easing.back(1.4)),
          useNativeDriver: NATIVE_DRIVER,
        }),
      ]),
    ]);

    const drifts = particleVals.slice(0, particleCount).map((value, index) =>
      Animated.sequence([
        Animated.delay(140 + index * 45),
        Animated.timing(value, {
          toValue: 1,
          duration: 700 + kinship.intensity * 4,
          easing: Easing.out(Easing.quad),
          useNativeDriver: NATIVE_DRIVER,
        }),
      ]),
    );

    const all = Animated.parallel([reveal, ...drifts]);
    all.start();
    return () => {
      all.stop();
      // Interrupted runs (reduce-motion flip / unmount) must leave readable copy.
      copy.setValue(1);
      scale.setValue(1);
    };
  }, [active, reduced, burst, particleCount, kinship.intensity, copy, scale, particleVals]);

  if (!active) return null;

  const specs = PARTICLE_SPECS.slice(0, particleCount);

  return (
    <View style={styles.root} pointerEvents="none" accessibilityElementsHidden>
      {specs.map((spec, index) => {
        const value = particleVals[index]!;
        return (
          <Animated.View
            key={index}
            style={[
              styles.mote,
              {
                width: spec.size,
                height: spec.size,
                borderRadius: spec.size / 2,
                backgroundColor: spec.color,
                marginLeft: spec.x,
                marginTop: spec.y,
                opacity: value.interpolate({
                  inputRange: [0, 0.2, 0.75, 1],
                  outputRange: [0, 0.85, 0.4, 0],
                }),
                transform: [
                  {
                    translateX: value.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0, spec.dx],
                    }),
                  },
                  {
                    translateY: value.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0, spec.dy],
                    }),
                  },
                  {
                    scale: value.interpolate({
                      inputRange: [0, 0.25, 1],
                      outputRange: [0.3, 1.05, 0.6],
                    }),
                  },
                ],
              },
            ]}
          />
        );
      })}
      <Animated.View
        style={[
          styles.copy,
          {
            opacity: copy,
            transform: [{ scale }],
          },
        ]}
      >
        <Txt
          variant={kinship.time === "day" ? "heading" : "body"}
          center
          tone="white"
          style={styles.headline}
        >
          {kinship.headline}
        </Txt>
        {kinship.placeNote ? (
          <Txt variant="quiet" tone="white" center style={styles.note}>
            {kinship.placeNote}
          </Txt>
        ) : null}
        {secondsLine ? (
          <Txt variant="quiet" tone="white" center style={styles.note}>
            {secondsLine}
          </Txt>
        ) : null}
      </Animated.View>
    </View>
  );
}

const PARTICLE_SPECS = [
  { x: -36, y: 4, size: 6, color: colors.logoWaveGreen, dx: -42, dy: -36, delay: 0 },
  { x: 40, y: -2, size: 5, color: colors.brandBlue, dx: 46, dy: -32, delay: 40 },
  { x: -8, y: 10, size: 7, color: colors.waterMid, dx: -10, dy: -48, delay: 80 },
  { x: 18, y: 8, size: 5, color: colors.logoWaveGreen, dx: 28, dy: -40, delay: 60 },
  { x: -52, y: -6, size: 4, color: colors.brandBlue, dx: -56, dy: -24, delay: 100 },
  { x: 56, y: 6, size: 6, color: colors.logoWaveGreen, dx: 52, dy: -28, delay: 120 },
] as const;

const styles = StyleSheet.create({
  root: {
    marginTop: space.sm,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 44,
    alignSelf: "stretch",
  },
  copy: {
    alignItems: "center",
    gap: 2,
    paddingHorizontal: space.sm,
    zIndex: 1,
  },
  headline: {
    textAlign: "center",
  },
  note: {
    opacity: 0.85,
  },
  mote: {
    position: "absolute",
    left: "50%",
    top: "40%",
  },
});
