import { useFocusEffect } from "expo-router";
import React, { useCallback, useMemo } from "react";
import { View } from "react-native";

import { accountListStyles as styles } from "@/components/account/styles";
import { Frost } from "@/components/Frost";
import { Header } from "@/components/Header";
import { Photo } from "@/components/Photo";
import { PhotoMetaChip } from "@/components/PhotoMetaChip";
import { Screen } from "@/components/Screen";
import { Txt } from "@/components/Txt";
import { buildAccountSentRipples } from "@/core/accountLists";
import {
  demoInboxBuildEnabled,
  demoSentRippleThumbMine,
  demoSentRippleThumbTheirs,
  isDemoPhotoId,
  mergeDemoSentRipples,
} from "@/core/demoInbox";
import type { SentRipple } from "@/core/types";
import { sceneFor } from "@/data/scenes";
import { useAppState } from "@/state/AppState";

function sentThumb(
  row: SentRipple,
  side: "mine" | "theirs",
): { uri: string | null; localSource?: number | { uri: string } | null; ownPhotoId?: string } {
  const photoId = side === "mine" ? row.myPhotoId : row.theirPhotoId;
  const uri = side === "mine" ? (row.myUri ?? null) : (row.theirUri ?? null);
  const demoBundled =
    demoInboxBuildEnabled() && isDemoPhotoId(photoId)
      ? side === "mine"
        ? demoSentRippleThumbMine(row)
        : demoSentRippleThumbTheirs(row)
      : null;
  if (demoBundled) {
    return { uri: null, localSource: demoBundled };
  }
  return {
    uri,
    ownPhotoId: uri ? undefined : photoId,
  };
}

export default function AccountYourRipplesScreen() {
  const { sentRipples, waves, syncNow } = useAppState();

  useFocusEffect(
    useCallback(() => {
      void syncNow({ force: true });
    }, [syncNow]),
  );

  const rows = useMemo(() => {
    const merged = demoInboxBuildEnabled()
      ? mergeDemoSentRipples(sentRipples)
      : sentRipples;
    return buildAccountSentRipples(merged, waves);
  }, [sentRipples, waves]);

  return (
    <Screen scroll scene={sceneFor.account}>
      <Header />
      <Frost kind="card" style={styles.card} contentStyle={styles.cardPad}>
        <Txt variant="title">Ripples you sent</Txt>
        <Txt tone="secondary" style={styles.hint}>
          Waiting for the other person to Wave back.
        </Txt>
        <Txt tone="quiet" variant="quiet" style={styles.hint}>
          Ripples you receive stay on the Waves tab.
        </Txt>
        {rows.length === 0 ? (
          <Txt tone="secondary" style={styles.empty}>
            When you offer a Ripple from Match, the pair waits here until they respond or it
            becomes a Wave.
          </Txt>
        ) : (
          <View style={styles.pairList}>
            {rows.map((row) => {
              const mine = sentThumb(row, "mine");
              const theirs = sentThumb(row, "theirs");
              return (
                <View
                  key={row.id}
                  accessibilityLabel="Ripple you sent, waiting on them"
                  style={styles.pairRow}
                >
                  <View style={styles.pairThumbs}>
                    <Photo {...mine} style={styles.pairThumb} quiet />
                    <Photo {...theirs} style={styles.pairThumb} quiet />
                  </View>
                  <View style={{ flex: 1, marginLeft: 12, gap: 4 }}>
                    <Txt tone="secondary">Waiting for them</Txt>
                    <PhotoMetaChip
                      emotion={row.theirEmotion ?? null}
                      topic={row.theirTopic ?? null}
                    />
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </Frost>
    </Screen>
  );
}