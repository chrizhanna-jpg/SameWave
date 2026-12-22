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
import { HomeLoopStepsList, HOME_LOOP_STEPS } from "@/components/homeLoopSteps";
import { Icon } from "@/components/Icon";
import { Txt } from "@/components/Txt";
import {
  markHomeWelcomeDismissedThisSession,
  setHomeWelcomeHidden,
} from "@/device/homeWelcomePrefs";
import { useReducedMotion } from "@/device/motion";
import { colors, font, space } from "@/theme";

type Props = {
  visible: boolean;
  onClose: () => void;
};

/**
 * One-time Home welcome — calm frosted card explaining the loop.
 */
export function HomeWelcomePopup({ visible, onClose }: Props) {
  const reduced = useReducedMotion();
  const [dontShow, setDontShow] = useState(false);
  const opacities = useMemo(
    () => HOME_LOOP_STEPS.map(() => new Animated.Value(reduced ? 1 : 0)),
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
    HOME_LOOP_STEPS.forEach((_, index) => {
      const opacity = opacities[index];
      if (!opacity) return;
      timers.push(
        setTimeout(() => {
          Animated.timing(opacity, {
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
    if (dontShow) {
      markHomeWelcomeDismissedThisSession();
      void setHomeWelcomeHidden(true).finally(onClose);
      return;
    }
    onClose();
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
          <Frost
            kind="card"
            intensity={82}
            fill="#F3EFE4"
            cardHighlight="transparent"
            contentStyle={styles.pad}
          >
            <Txt variant="title" center style={styles.title}>
              Welcome to SameWave
            </Txt>
            <HomeLoopStepsList opacities={opacities} />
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