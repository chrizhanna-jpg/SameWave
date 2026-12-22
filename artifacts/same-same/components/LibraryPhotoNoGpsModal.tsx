import React from "react";
import { Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";

import { Button } from "@/components/Button";
import { Txt } from "@/components/Txt";
import {
  LIBRARY_PHOTO_NO_GPS_BODY,
  LIBRARY_PHOTO_NO_GPS_CHOOSE_ANOTHER,
  LIBRARY_PHOTO_NO_GPS_HEADLINE,
  LIBRARY_PHOTO_NO_GPS_TAKE_PHOTO,
} from "@/core/libraryGpsPickModal";
import { colors, radius, space } from "@/theme";

type Props = {
  visible: boolean;
  onClose: () => void;
  onChooseAnother: () => void;
  onTakePhoto: () => void;
};

export function LibraryPhotoNoGpsModal({
  visible,
  onClose,
  onChooseAnother,
  onTakePhoto,
}: Props) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.scrim}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Dismiss"
        />
        <View style={styles.cardWrap} accessibilityViewIsModal>
          <ScrollView
            bounces={false}
            contentContainerStyle={styles.cardScroll}
            keyboardShouldPersistTaps="handled"
          >
            <View style={styles.card}>
              <Txt variant="heading" center style={styles.headline}>
                {LIBRARY_PHOTO_NO_GPS_HEADLINE}
              </Txt>
              <Txt tone="secondary" center style={styles.body}>
                {LIBRARY_PHOTO_NO_GPS_BODY}
              </Txt>
              <Button
                kind="soft"
                label={LIBRARY_PHOTO_NO_GPS_CHOOSE_ANOTHER}
                onPress={onChooseAnother}
                style={styles.action}
              />
              <Button
                kind="soft"
                label={LIBRARY_PHOTO_NO_GPS_TAKE_PHOTO}
                onPress={onTakePhoto}
                style={styles.action}
              />
              <Button kind="quiet" label="Close" onPress={onClose} style={styles.close} />
            </View>
          </ScrollView>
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
    maxWidth: 380,
    maxHeight: "85%",
  },
  cardScroll: {
    flexGrow: 1,
    justifyContent: "center",
  },
  card: {
    backgroundColor: colors.background,
    borderRadius: radius.lg,
    borderWidth: 2,
    borderColor: colors.textPrimary,
    paddingHorizontal: space.lg,
    paddingVertical: space.lg,
    gap: space.sm,
  },
  headline: { marginBottom: space.xs },
  body: { marginBottom: space.xs },
  action: { alignSelf: "stretch" },
  close: { alignSelf: "stretch", marginTop: space.xs },
});