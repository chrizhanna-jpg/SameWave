import React, { useCallback, useState } from "react";
import { Modal, Pressable, Share, StyleSheet, View } from "react-native";

import { Button } from "@/components/Button";
import { Frost } from "@/components/Frost";
import { Txt } from "@/components/Txt";
import {
  INVITE_FRIEND_BUTTON,
  INVITE_FRIEND_LINE,
  INVITE_FRIEND_SKIP,
  inviteShareMessage,
} from "@/core/inviteFriend";
import { colors, space } from "@/theme";

type Props = {
  visible: boolean;
  inviteUrl: string;
  onDone: () => void;
};

/**
 * Minimal one-time invite prompt after Wave ceremony.
 * Share opens the OS sheet; Skip / share / dismiss all call onDone once.
 */
export function InviteFriendPrompt({ visible, inviteUrl, onDone }: Props) {
  const [busy, setBusy] = useState(false);

  const finish = useCallback(() => {
    onDone();
  }, [onDone]);

  const onInvite = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    try {
      await Share.share({
        message: inviteShareMessage(inviteUrl),
        url: inviteUrl,
        title: "SameWave",
      });
    } catch {
      // Cancel / share failure — still mark prompted so we never nag.
    } finally {
      setBusy(false);
      finish();
    }
  }, [busy, finish, inviteUrl]);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={finish}
    >
      <View style={styles.scrim}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={finish}
          accessibilityRole="button"
          accessibilityLabel="Skip invite"
        />
        <View style={styles.cardWrap} accessibilityViewIsModal>
          <Frost kind="card" intensity={80} contentStyle={styles.pad}>
            <Txt variant="body" center style={styles.line}>
              {INVITE_FRIEND_LINE}
            </Txt>
            <Button
              kind="main"
              label={INVITE_FRIEND_BUTTON}
              onPress={() => void onInvite()}
              busy={busy}
              style={styles.btn}
              accessibilityHint="Opens the system share sheet with an invite link"
            />
            <Button
              kind="quiet"
              label={INVITE_FRIEND_SKIP}
              onPress={finish}
              disabled={busy}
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
    gap: space.md,
    paddingVertical: space.lg,
    paddingHorizontal: space.lg,
  },
  line: { marginBottom: space.xs },
  btn: { alignSelf: "stretch" },
});
