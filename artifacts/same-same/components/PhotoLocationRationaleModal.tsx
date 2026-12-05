import React from "react";
import { Modal, Pressable, StyleSheet, View } from "react-native";

import { Button } from "@/components/Button";
import { Frost } from "@/components/Frost";
import { Txt } from "@/components/Txt";
import {
  PHOTO_LOCATION_RATIONALE_BODY,
  PHOTO_LOCATION_RATIONALE_TITLE,
} from "@/core/photoLocationPermission";
import { finishPhotoLocationRationale } from "@/device/photoLocationRationaleGate";
import { colors, space } from "@/theme";

type Props = {
  visible: boolean;
};

export function PhotoLocationRationaleModal({ visible }: Props) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={() => finishPhotoLocationRationale(false)}
    >
      <View style={styles.scrim}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={() => finishPhotoLocationRationale(false)}
          accessibilityRole="button"
          accessibilityLabel="Dismiss"
        />
        <View style={styles.cardWrap} accessibilityViewIsModal>
          <Frost kind="card" intensity={80} contentStyle={styles.pad}>
            <Txt variant="heading" style={styles.title}>
              {PHOTO_LOCATION_RATIONALE_TITLE}
            </Txt>
            <Txt tone="secondary" style={styles.body}>
              {PHOTO_LOCATION_RATIONALE_BODY}
            </Txt>
            <Button
              kind="main"
              label="Continue"
              onPress={() => finishPhotoLocationRationale(true)}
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
    padding: space.lg,
  },
  cardWrap: { width: "100%", maxWidth: 400 },
  pad: { padding: space.lg },
  title: { marginBottom: space.sm },
  body: { marginBottom: space.lg },
  btn: { marginTop: space.xs },
});