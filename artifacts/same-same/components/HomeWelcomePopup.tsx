import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  Modal,
  Pressable,
  StyleSheet,
  Switch,
  View,
} from "react-native";

import { Button } from "@/components/Button";
import { Frost } from "@/components/Frost";
import { Icon } from "@/components/Icon";
import { RippleMark } from "@/components/RippleMark";
import { Txt } from "@/components/Txt";
import { WaveMark } from "@/components/WaveMark";
import { setHomeWelcomeHidden } from "@/device/homeWelcomePrefs";
import { useReducedMotion } from "@/device/motion";
import { colors, font, space } from "@/theme";

type Props = {
  visible: boolean;
  onClose: () => void;
};

const STEPS = [
  {
    icon: "camera" as const,
    text: "Snap & upload",
  },
  {
    mark: "ripple" as const,
    text: "Match & tap Ripple",
  },
  {
    mark: "wave" as const,
    text: "Wave back when they match",
  },
] as const;

function StepIcon({ index, size }: { index: number; size: number }) {
  if (index === 0) {
    return <Icon name="camera" size={size} color={colors.waterMuted} />;
  }
  if (index === 1) {
    return <RippleMark size={size} animated={false} color={colors.waterMuted} />;
  }
  return <WaveMark width={size} tintColor={colors.waterMuted} />;
}

/**
 * One-time Home welcome — calm frosted card explaining the loop.
 */
export function HomeWelcomePopup({ visible, onClose }: Props) {
  const reduced = useReducedMotion();
  const [dontShow, setDontShow] = useState(false);
  const opacities = useMemo(
    () => STEPS.map(() => new Animated.Value(reduced ? 1 : 0)),
    [reduced],
  );
  const ran = useRef(false);

  useEffect(() => {
    if (!visible) {
      ran.current = false;
      if (!reduced) {
        for (const v of opacities) v.setValue(0);
      }
      return;
    }
    if (reduced || ran.current) return;
    ran.current = true;
  }, [visible, reduced, opacities]);

  useEffect(() => {
    if (!visible || reduced) return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    STEPS.forEach((_, index) => {
      timers.push(
        setTimeout(() => {
          Animated.timing(opacities[index], {
            toValue: 1,
            duration: 320,
            useNativeDriver: true,
          }).start();
        }, index * 320),
      );
    });
    return () => {
      for (const t of timers) clearTimeout(t);
    };
  }, [visible, reduced, opacities]);

  const finish = () => {
    void setHomeWelcomeHidden(dontShow).finally(onClose);
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={finish}>
      <View style={styles.scrim}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={finish}
          accessibilityRole="button"
          accessibilityLabel="Close welcome"
        />
        <View style={styles.cardWrap} accessibilityViewIsModal>
          <Frost kind="card" intensity={82} contentStyle={styles.pad}>
            <Txt variant="title" center style={styles.title}>
              Welcome to SameWave
            </Txt>
            <Txt tone="secondary" center style={styles.lead}>
              Someone, somewhere may be having a similar moment.
            </Txt>
            <View style={styles.steps}>
              {STEPS.map((step, index) => (
                <Animated.View
                  key={step.text}
                  style={[styles.stepRow, { opacity: opacities[index] }]}
                >
                  <View style={styles.stepIcon}>
                    <StepIcon index={index} size={28} />
                  </View>
                  <Txt style={styles.stepText}>{step.text}</Txt>
                </Animated.View>
              ))}
            </View>
            <Button kind="soft" label="Got it" onPress={finish} style={styles.gotIt} />
            <View style={styles.toggleRow}>
              <Txt variant="quiet" tone="secondary">
                Don&apos;t show again
              </Txt>
              <Switch
                value={dontShow}
                onValueChange={setDontShow}
                accessibilityLabel="Don't show again"
              />
            </View>
            <Pressable
              onPress={finish}
              accessibilityRole="button"
              accessibilityLabel="Close"
              hitSlop={12}
              style={styles.closeHit}
            >
              <Icon name="close" size={22} color={colors.waterMuted} />
            </Pressable>
          </Frost>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: {
    flex: 1,
    backgroundColor: "rgba(18, 28, 32, 0.42)",
    justifyContent: "center",
    paddingHorizontal: space.lg,
  },
  cardWrap: { width: "100%", maxWidth: 400, alignSelf: "center" },
  pad: {
    paddingHorizontal: space.lg,
    paddingVertical: space.lg,
    gap: space.sm,
  },
  title: { fontFamily: font.bold },
  lead: { marginBottom: space.xs },
  steps: { gap: space.md, marginVertical: space.sm },
  stepRow: { flexDirection: "row", alignItems: "center", gap: space.md },
  stepIcon: {
    width: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  stepText: { flex: 1 },
  gotIt: { marginTop: space.sm },
  toggleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: space.xs,
  },
  closeHit: {
    position: "absolute",
    top: space.sm,
    right: space.sm,
    padding: space.xs,
  },
});