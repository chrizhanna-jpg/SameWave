import * as Location from "expo-location";
import React, { useCallback, useEffect, useState } from "react";
import {
  AppState,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";

import { Button } from "@/components/Button";
import { Txt } from "@/components/Txt";
import {
  GPS_ACCESS_BUTTON_LABEL,
  GPS_ACCESS_MODAL_HEADLINE,
  GPS_ACCESS_MODAL_LIBRARY_EXTRA,
  GPS_ACCESS_MODAL_PRIVACY,
  gpsAccessModalButtons,
  gpsAccessModalReadyToDismiss,
  type GpsAccessModalVariant,
  type GpsAccessSnapshot,
} from "@/core/gpsAccessModal";
import { readGpsAccessSnapshot } from "@/device/gpsAccessSnapshot";
import { openDeviceLocationSettings, warmLocation } from "@/device/location";
import { colors, radius, space } from "@/theme";

type Props = {
  visible: boolean;
  variant: GpsAccessModalVariant;
  onClose: () => void;
};

export function GpsAccessModal({ visible, variant, onClose }: Props) {
  const [snapshot, setSnapshot] = useState<GpsAccessSnapshot | null>(null);

  const refresh = useCallback(
    async (dismissIfReady: boolean) => {
      const next = await readGpsAccessSnapshot();
      setSnapshot(next);
      if (dismissIfReady && gpsAccessModalReadyToDismiss(next)) {
        warmLocation();
        onClose();
      }
      return next;
    },
    [onClose],
  );

  useEffect(() => {
    if (!visible) {
      setSnapshot(null);
      return;
    }
    void refresh(false);
  }, [visible, refresh]);

  useEffect(() => {
    if (!visible) return;
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") void refresh(true);
    });
    return () => sub.remove();
  }, [visible, refresh]);

  const buttons = snapshot ? gpsAccessModalButtons(snapshot, variant) : [];

  const onAllowForeground = () => {
    void (async () => {
      if (Platform.OS === "web") return;
      await Location.requestForegroundPermissionsAsync().catch(() => undefined);
      await refresh(false);
    })();
  };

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
          accessibilityLabel="Dismiss location help"
        />
        <View style={styles.cardWrap} accessibilityViewIsModal>
          <ScrollView
            bounces={false}
            contentContainerStyle={styles.cardScroll}
            keyboardShouldPersistTaps="handled"
          >
            <View style={styles.card}>
              <Txt variant="heading" center style={styles.headline}>
                {GPS_ACCESS_MODAL_HEADLINE}
              </Txt>
              <Txt tone="secondary" center style={styles.body}>
                {GPS_ACCESS_MODAL_PRIVACY}
              </Txt>
              {variant === "library" ? (
                <Txt tone="secondary" center style={styles.body}>
                  {GPS_ACCESS_MODAL_LIBRARY_EXTRA}
                </Txt>
              ) : null}
              {buttons.map((id) => (
                <Button
                  key={id}
                  kind="soft"
                  label={GPS_ACCESS_BUTTON_LABEL[id]}
                  onPress={() => {
                    if (id === "allow_foreground") onAllowForeground();
                    else if (id === "turn_on_device_gps") {
                      void openDeviceLocationSettings().catch(() => undefined);
                    } else {
                      void Linking.openSettings().catch(() => undefined);
                    }
                  }}
                  style={styles.action}
                />
              ))}
              <Button
                kind="quiet"
                label="Close"
                onPress={onClose}
                style={styles.close}
              />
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