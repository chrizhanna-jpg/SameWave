import React from "react";
import { Linking, Modal, Pressable, StyleSheet, View } from "react-native";

import { Button } from "@/components/Button";
import { Frost } from "@/components/Frost";
import { Txt } from "@/components/Txt";
import {
  PUSH_DENIED_NUDGE_BODY,
  PUSH_DENIED_NUDGE_NOT_NOW,
  PUSH_DENIED_NUDGE_OPEN_SETTINGS,
  PUSH_DENIED_NUDGE_TITLE,
} from "@/core/pushDeniedNudge";
import { colors, space } from "@/theme";

type Props = {
  visible: boolean;
  onOpenSettings: () => void;
  onNotNow: () => void;
};

/**
 * Friendly settings nudge when OS notification permission is denied
 * (Android cannot show the system prompt again).
 */
export function PushDeniedNudgeModal({
  visible,
  onOpenSettings,
  onNotNow,
}: Props) {
  const openSettings = () => {
    onOpenSettings();
    void Linking.openSettings().catch(() => undefined);
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onNotNow}
    >
      <View style={styles.scrim}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onNotNow}
          accessibilityRole="button"
          accessibilityLabel="Dismiss"
        />
        <View style={styles.cardWrap} accessibilityViewIsModal>
          <Frost kind="card" intensity={80} contentStyle={styles.pad}>
            <Txt variant="heading" style={styles.title}>
              {PUSH_DENIED_NUDGE_TITLE}
            </Txt>
            <Txt tone="secondary" style={styles.body}>
              {PUSH_DENIED_NUDGE_BODY}
            </Txt>
            <Button
              kind="main"
              label={PUSH_DENIED_NUDGE_OPEN_SETTINGS}
              onPress={openSettings}
              style={styles.btn}
            />
            <Button
              kind="soft"
              label={PUSH_DENIED_NUDGE_NOT_NOW}
              onPress={onNotNow}
              style={styles.btn}
            />
          </Frost>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: {
    flex: 1,
    backgroundColor: colors.overlayDark,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: space.lg,
  },
  cardWrap: {
    width: "100%",
    maxWidth: 360,
  },
  pad: {
    paddingHorizontal: space.lg,
    paddingVertical: space.lg,
    gap: space.sm,
    backgroundColor: colors.background,
  },
  title: { marginBottom: 0 },
  body: { marginBottom: space.sm },
  btn: { alignSelf: "stretch", marginTop: space.xs },
});
