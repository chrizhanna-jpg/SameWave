import React, { useEffect, useMemo, useRef } from "react";
import { Animated, Easing, StyleSheet, View } from "react-native";

import { NATIVE_DRIVER } from "@/device/motion";
import { colors, motion } from "@/theme";

interface Props {
  /** When true, plays the bloom + drift once. */
  active: boolean;
  /** Skip motion; show nothing (ceremony already jumps to done). */
  reduced: boolean;
}

/**
 * Calm post-wave celebration: a soft brand-blue bloom from the seam plus a
 * few drifting motes. Understated — Expo Go–friendly RN Animated only.
 */
const PARTICLE_SPECS = [
  { x: -72, y: 8, size: 7, color: colors.softAccent, dx: -28, dy: -64, delay: 0 },
  { x: 54, y: -6, size: 6, color: colors.brandBlue, dx: 36, dy: -58, delay: 80 },
  { x: -18, y: 22, size: 5, color: colors.waterMid, dx: -12, dy: -78, delay: 140 },
  { x: 28, y: 18, size: 8, color: colors.softAccent, dx: 22, dy: -70, delay: 40 },
  { x: -48, y: -14, size: 5, color: colors.waterPale, dx: -40, dy: -48, delay: 120 },
  { x: 70, y: 14, size: 6, color: colors.brandBlue, dx: 48, dy: -52, delay: 200 },
] as const;

export function WaveCelebrationOverlay({ active, reduced }: Props) {
  const bloom = useRef(new Animated.Value(0)).current;
  const particleVals = useMemo(
    () => PARTICLE_SPECS.map(() => new Animated.Value(0)),
    [],
  );

  useEffect(() => {
    if (!active || reduced) {
      bloom.setValue(0);
      particleVals.forEach((v) => v.setValue(0));
      return;
    }
    bloom.setValue(0);
    particleVals.forEach((v) => v.setValue(0));

    const bloomAnim = Animated.sequence([
      Animated.timing(bloom, {
        toValue: 1,
        duration: motion.waveSplash * 0.5,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: NATIVE_DRIVER,
      }),
      Animated.timing(bloom, {
        toValue: 0,
        duration: motion.waveSplash * 0.7,
        easing: Easing.in(Easing.quad),
        useNativeDriver: NATIVE_DRIVER,
      }),
    ]);

    const drifts = particleVals.map((value, index) => {
      const spec = PARTICLE_SPECS[index]!;
      return Animated.sequence([
        Animated.delay(spec.delay),
        Animated.timing(value, {
          toValue: 1,
          duration: motion.waveSplash + 400,
          easing: Easing.out(Easing.quad),
          useNativeDriver: NATIVE_DRIVER,
        }),
      ]);
    });

    const all = Animated.parallel([bloomAnim, ...drifts]);
    all.start();
    return () => all.stop();
  }, [active, reduced, bloom, particleVals]);

  if (!active || reduced) return null;

  return (
    <View style={styles.root} pointerEvents="none" accessibilityElementsHidden>
      <Animated.View
        style={[
          styles.bloom,
          {
            opacity: bloom.interpolate({
              inputRange: [0, 0.35, 1],
              outputRange: [0, 0.34, 0],
            }),
            transform: [
              {
                scale: bloom.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.35, 1.55],
                }),
              },
            ],
          },
        ]}
      />
      {PARTICLE_SPECS.map((spec, index) => {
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
                left: "50%",
                top: "50%",
                marginLeft: spec.x,
                marginTop: spec.y,
                opacity: value.interpolate({
                  inputRange: [0, 0.15, 0.7, 1],
                  outputRange: [0, 0.55, 0.28, 0],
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
                      inputRange: [0, 0.2, 1],
                      outputRange: [0.4, 1, 0.7],
                    }),
                  },
                ],
              },
            ]}
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 2,
  },
  bloom: {
    position: "absolute",
    width: 280,
    height: 280,
    borderRadius: 140,
    backgroundColor: colors.softAccent,
  },
  mote: {
    position: "absolute",
  },
});
