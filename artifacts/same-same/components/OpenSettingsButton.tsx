import React from "react";
import { Linking, Pressable, StyleSheet, View, type ViewStyle } from "react-native";

import { Icon } from "@/components/Icon";
import { Txt } from "@/components/Txt";
import { colors, layout, radius, space } from "@/theme";

type Props = {
  label?: string;
  onPress?: () => void;
  style?: ViewStyle;
  accessibilityHint?: string;
};

/** Tappable settings shortcut — bordered soft button with a gear icon. */
export function OpenSettingsButton({
  label = "Open settings",
  onPress,
  style,
  accessibilityHint,
}: Props) {
  const open = () => {
    if (onPress) onPress();
    void Linking.openSettings().catch(() => undefined);
  };

  return (
    <Pressable
      onPress={open}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      hitSlop={layout.hitSlop}
      style={({ pressed }) => [styles.btn, pressed && styles.pressed, style]}
    >
      <View style={styles.row}>
        <Icon name="settings" size={18} color={colors.textPrimary} />
        <Txt variant="button" tone="primary" numberOfLines={1}>
          {label}
        </Txt>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: {
    alignSelf: "center",
    paddingVertical: space.sm,
    paddingHorizontal: space.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.softAccent,
  },
  pressed: { opacity: 0.85 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  },
});