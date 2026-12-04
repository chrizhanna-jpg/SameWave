import React from "react";
import { Modal, Pressable, StyleSheet, View } from "react-native";

import { Button } from "@/components/Button";
import { Frost } from "@/components/Frost";
import { Icon } from "@/components/Icon";
import { Txt } from "@/components/Txt";
import { colors, layout, space } from "@/theme";

/** Close label shared by Waves / Compose section help modals. */
export const SECTION_HELP_CLOSE = "Close";

type HelpButtonProps = {
  onPress: () => void;
  accessibilityLabel: string;
};

/**
 * Compact ? control beside a section heading — same hit target / icon as the
 * Waves tab SectionHeading help button.
 */
export function SectionHelpButton({ onPress, accessibilityLabel }: HelpButtonProps) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={layout.hitSlop}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={styles.helpHit}
    >
      <Icon name="help" size={18} color={colors.waterMuted} />
    </Pressable>
  );
}

type HelpModalProps = {
  visible: boolean;
  title: string;
  body: string;
  onClose: () => void;
};

/** Frosted explainer modal used by Waves section help and Compose sound help. */
export function SectionHelpModal({ visible, title, body, onClose }: HelpModalProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.helpScrim}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Dismiss help"
        />
        <View style={styles.helpCardWrap} accessibilityViewIsModal>
          <Frost kind="card" intensity={80} contentStyle={styles.helpPad}>
            <Txt variant="heading" style={styles.helpTitle}>
              {title}
            </Txt>
            <Txt tone="secondary" style={styles.helpBody}>
              {body}
            </Txt>
            <Button
              kind="soft"
              label={SECTION_HELP_CLOSE}
              onPress={onClose}
              style={styles.helpClose}
            />
          </Frost>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  /** Compact ? beside the section title — hitSlop keeps the tap target easy. */
  helpHit: {
    width: 24,
    height: 24,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  helpScrim: {
    flex: 1,
    backgroundColor: colors.overlayDark,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: space.lg,
  },
  helpCardWrap: {
    width: "100%",
    maxWidth: 360,
  },
  helpPad: {
    paddingHorizontal: space.lg,
    paddingVertical: space.lg,
    gap: space.sm,
    backgroundColor: colors.background,
  },
  helpTitle: { marginBottom: 0 },
  helpBody: { marginBottom: space.sm },
  helpClose: { alignSelf: "stretch", marginTop: space.sm },
});
