import React from "react";
import { StyleSheet, View } from "react-native";

import { Button } from "@/components/Button";
import { Txt } from "@/components/Txt";
import {
  GALLERY_LOCATION_PERMISSION_NUDGE_ALLOW,
  GALLERY_LOCATION_PERMISSION_NUDGE_BODY,
  GALLERY_LOCATION_PERMISSION_NUDGE_SETTINGS,
} from "@/core/galleryLocationPermissionNudge";
import { colors, space } from "@/theme";

type Props = {
  visible: boolean;
  canRequest: boolean;
  onFix: () => void;
};

/**
 * Non-blocking hint during gallery pick / upload when photo-location OS access
 * is off. Uploads without embedded GPS still proceed when metadata allows.
 */
export function GalleryLocationPermissionBanner({ visible, canRequest, onFix }: Props) {
  if (!visible) return null;

  return (
    <View style={styles.wrap} accessibilityRole="alert">
      <Txt variant="body" style={styles.text}>
        {GALLERY_LOCATION_PERMISSION_NUDGE_BODY}
      </Txt>
      <Button
        kind="soft"
        label={
          canRequest
            ? GALLERY_LOCATION_PERMISSION_NUDGE_ALLOW
            : GALLERY_LOCATION_PERMISSION_NUDGE_SETTINGS
        }
        onPress={onFix}
        style={styles.btn}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginTop: space.sm,
    marginBottom: space.sm,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.waterSoft,
    backgroundColor: colors.surface,
    gap: space.sm,
  },
  text: {
    color: colors.ink,
    fontSize: 14,
    lineHeight: 20,
  },
  btn: { alignSelf: "stretch" },
});