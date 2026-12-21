import React from "react";
import { Animated, StyleSheet, View } from "react-native";

import { Icon } from "@/components/Icon";
import { MATCH_RIPPLE_INK, RippleMark } from "@/components/RippleMark";
import { Txt } from "@/components/Txt";
import { WaveMark } from "@/components/WaveMark";
import { colors, font, space } from "@/theme";

export const HOME_LOOP_STEPS = [
  {
    icon: "camera" as const,
    text: "Capture & upload",
  },
  {
    mark: "ripple" as const,
    text: "Match & send a Ripple",
  },
  {
    mark: "wave" as const,
    text: "Catch a Wave if they match back",
  },
] as const;

function StepIcon({ index, size }: { index: number; size: number }) {
  if (index === 0) {
    return <Icon name="camera" size={size} color={colors.brandBlue} />;
  }
  if (index === 1) {
    const rippleSize = Math.round(size * 1.5);
    return (
      <RippleMark size={rippleSize} animated={false} color={MATCH_RIPPLE_INK} />
    );
  }
  const waveWidth = Math.round(size * 1.4);
  return <WaveMark width={waveWidth} />;
}

type HomeLoopStepsListProps = {
  opacities?: Animated.Value[];
};

/** Numbered 1–2–3 loop steps shared by Home welcome and Help pop-ups. */
export function HomeLoopStepsList({ opacities }: HomeLoopStepsListProps) {
  return (
    <View style={styles.steps}>
      {HOME_LOOP_STEPS.map((step, index) => {
        const row = (
          <View style={styles.stepRow}>
            <Txt variant="heading" tone="primary" style={styles.stepNum}>
              {index + 1}
            </Txt>
            <View style={styles.stepIcon}>
              <StepIcon index={index} size={28} />
            </View>
            <Txt style={styles.stepText}>{step.text}</Txt>
          </View>
        );
        if (opacities?.[index]) {
          return (
            <Animated.View key={step.text} style={{ opacity: opacities[index] }}>
              {row}
            </Animated.View>
          );
        }
        return <View key={step.text}>{row}</View>;
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  steps: { gap: space.md, marginVertical: space.sm },
  stepRow: { flexDirection: "row", alignItems: "center", gap: space.sm },
  stepNum: {
    width: 18,
    textAlign: "center",
    fontFamily: font.bold,
    fontWeight: "700",
    color: colors.ink,
  },
  stepIcon: {
    width: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  stepText: { flex: 1 },
});