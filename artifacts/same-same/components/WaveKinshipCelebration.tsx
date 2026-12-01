import React, { useEffect, useRef } from "react";
import { Animated, Easing, Pressable, StyleSheet, View } from "react-native";

import { Scrim } from "@/components/Scrim";
import { Txt } from "@/components/Txt";
import {
  kinshipShowsBurst,
  type WaveKinship,
} from "@/core/waveKinship";
import { NATIVE_DRIVER } from "@/device/motion";
import { colors, motion, space } from "@/theme";

interface Props {
  active: boolean;
  reduced: boolean;
  kinship: WaveKinship;
  onSkip: () => void;
}

/**
 * Layered on the Wave ceremony. Intensity scales bloom size/opacity; planet-only
 * stays a quiet headline (no burst). Tap skips. No sound — mute stays as-is.
 */
export function WaveKinshipCelebration({
  active,
  reduced,
  kinship,
  onSkip,
}: Props) {
  const bloom = useRef(new Animated.Value(0)).current;
  const ring = useRef(new Animated.Value(0)).current;
  const copy = useRef(new Animated.Value(0)).current;
  const burst = kinshipShowsBurst(kinship);
  const intensity = Math.min(6, Math.max(0, kinship.intensity));
  const bloomPeak = 0.16 + intensity * 0.04;
  const bloomScale = 1.15 + intensity * 0.12;
  const ringScale = 1.4 + intensity * 0.14;

  useEffect(() => {
    if (!active) {
      bloom.setValue(0);
      ring.setValue(0);
      copy.setValue(0);
      return;
    }
    if (reduced) {
      bloom.setValue(0);
      ring.setValue(0);
      copy.setValue(1);
      return;
    }
    bloom.setValue(0);
    ring.setValue(0);
    copy.setValue(0);
    const parts: Animated.CompositeAnimation[] = [
      Animated.timing(copy, {
        toValue: 1,
        duration: motion.fade,
        delay: burst ? 160 : 40,
        useNativeDriver: NATIVE_DRIVER,
      }),
    ];
    if (burst) {
      parts.push(
        Animated.sequence([
          Animated.timing(bloom, {
            toValue: 1,
            duration: motion.waveSplash * 0.5,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: NATIVE_DRIVER,
          }),
          Animated.timing(bloom, {
            toValue: 0.3,
            duration: motion.waveSplash * 0.8,
            easing: Easing.inOut(Easing.quad),
            useNativeDriver: NATIVE_DRIVER,
          }),
        ]),
        Animated.timing(ring, {
          toValue: 1,
          duration: motion.waveSplash + 420,
          easing: Easing.out(Easing.quad),
          useNativeDriver: NATIVE_DRIVER,
        }),
      );
    }
    const anim = Animated.parallel(parts);
    anim.start();
    return () => anim.stop();
  }, [active, reduced, burst, bloom, ring, copy, kinship.intensity]);

  if (!active) return null;

  return (
    <Pressable
      style={styles.root}
      onPress={onSkip}
      accessibilityRole="button"
      accessibilityLabel={kinship.headline}
      accessibilityHint="Tap to dismiss this celebration"
    >
      {!reduced && burst ? (
        <>
          <Animated.View
            pointerEvents="none"
            style={[
              styles.bloomGreen,
              {
                opacity: bloom.interpolate({
                  inputRange: [0, 0.35, 1],
                  outputRange: [0, bloomPeak, bloomPeak * 0.35],
                }),
                transform: [
                  {
                    scale: bloom.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0.22, bloomScale],
                    }),
                  },
                ],
              },
            ]}
          />
          <Animated.View
            pointerEvents="none"
            style={[
              styles.bloomBlue,
              {
                opacity: ring.interpolate({
                  inputRange: [0, 0.25, 1],
                  outputRange: [0, Math.min(0.42, bloomPeak + 0.08), 0],
                }),
                transform: [
                  {
                    scale: ring.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0.35, ringScale],
                    }),
                  },
                ],
              },
            ]}
          />
        </>
      ) : null}
      <Animated.View style={[styles.copyWrap, { opacity: copy }]}>
        <Scrim kind="light" style={[styles.copyScrim, !burst && styles.copyGentle]}>
          <Txt
            variant={burst ? "heading" : "body"}
            center
            overPhoto
            style={styles.headline}
          >
            {kinship.headline}
          </Txt>
          {burst && kinship.place !== "planet" ? (
            <Txt variant="quiet" tone="secondary" center overPhoto>
              Everybody lives on the same planet
            </Txt>
          ) : null}
          <Txt variant="quiet" tone="quiet" center style={styles.skipHint}>
            Tap to continue
          </Txt>
        </Scrim>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 3,
  },
  bloomGreen: {
    position: "absolute",
    width: 280,
    height: 280,
    borderRadius: 140,
    backgroundColor: colors.logoWaveGreen,
  },
  bloomBlue: {
    position: "absolute",
    width: 220,
    height: 220,
    borderRadius: 110,
    backgroundColor: colors.brandBlue,
  },
  copyWrap: {
    maxWidth: 320,
    paddingHorizontal: space.lg,
  },
  copyScrim: {
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    gap: space.xs,
    alignItems: "center",
  },
  copyGentle: {
    paddingVertical: space.sm,
  },
  headline: {
    color: colors.ink,
  },
  skipHint: {
    marginTop: space.sm,
  },
});
