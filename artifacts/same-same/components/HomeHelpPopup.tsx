import React from "react";
import { Modal, Pressable, StyleSheet, View } from "react-native";

import { Button } from "@/components/Button";
import { Frost } from "@/components/Frost";
import { HomeLoopStepsList } from "@/components/homeLoopSteps";
import { Icon } from "@/components/Icon";
import { Txt } from "@/components/Txt";
import { HOME_HELP_COPY_MARKER, HOME_HELP_INTRO_COPY } from "@/core/homeHelpCopy";
import { colors, font, space } from "@/theme";

void HOME_HELP_COPY_MARKER;

type Props = {
  visible: boolean;
  onClose: () => void;
};

/** Home toolbar Help (?) — separate from the first-run welcome pop-up. */
export function HomeHelpPopup({ visible, onClose }: Props) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.scrim}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close help"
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
            <Txt tone="secondary" style={styles.body}>
              {HOME_HELP_INTRO_COPY}
            </Txt>
            <HomeLoopStepsList />
            <Button kind="soft" label="Got it" onPress={onClose} style={styles.gotIt} />
            <Pressable
              onPress={onClose}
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
    gap: space.md,
  },
  title: { fontFamily: font.bold },
  body: { lineHeight: 22 },
  gotIt: { marginTop: space.sm },
  closeHit: {
    position: "absolute",
    top: space.sm,
    right: space.sm,
    padding: space.xs,
  },
});