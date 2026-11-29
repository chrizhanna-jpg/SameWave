/**
 * In-app topic review is locked.
 *
 * Chris (29 Nov): promote / merge / leave happen on the web moderation
 * screen only. This route stays so old links do not crash; it does not
 * expose promote controls.
 */
import { useRouter } from "expo-router";
import React from "react";
import { Linking, StyleSheet } from "react-native";

import { Button } from "@/components/Button";
import { Frost } from "@/components/Frost";
import { Header } from "@/components/Header";
import { Screen } from "@/components/Screen";
import { Txt } from "@/components/Txt";
import { sceneFor } from "@/data/scenes";
import { space } from "@/theme";

const WEB_MODERATION_URL = "https://samewave.onrender.com/moderation";

export default function TopicReviewScreen() {
  const router = useRouter();

  return (
    <Screen scroll scene={sceneFor.home}>
      <Header onPress={() => router.back()} />
      <Txt variant="title" style={styles.title}>
        Topic suggestions
      </Txt>
      <Txt tone="secondary" style={styles.lead}>
        Promoting Something else topics is done on the web moderation screen
        by individual moderator accounts. It is not available in the app, so
        regular users cannot approve topics from here.
      </Txt>
      <Frost kind="card" style={styles.card} contentStyle={styles.cardPad}>
        <Txt>
          Moderators: open the web screen, sign in with your own username and
          password, then promote or leave suggestions there.
        </Txt>
        <Button
          label="Open web moderation"
          onPress={() => {
            void Linking.openURL(WEB_MODERATION_URL);
          }}
        />
        <Txt variant="quiet" tone="secondary">
          {WEB_MODERATION_URL}
        </Txt>
      </Frost>
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: {
    paddingHorizontal: space.lg,
    marginBottom: space.sm,
  },
  lead: {
    paddingHorizontal: space.lg,
    marginBottom: space.sm,
  },
  card: {
    marginHorizontal: space.lg,
    marginBottom: space.md,
  },
  cardPad: {
    padding: space.md,
    gap: space.sm,
  },
});
