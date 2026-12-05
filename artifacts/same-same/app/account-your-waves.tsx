import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useMemo } from "react";
import { Pressable, View } from "react-native";

import { accountListStyles as styles } from "@/components/account/styles";
import { Frost } from "@/components/Frost";
import { Header } from "@/components/Header";
import { Photo } from "@/components/Photo";
import { Screen } from "@/components/Screen";
import { Txt } from "@/components/Txt";
import {
  ACCOUNT_WAVES_CREATED_EMPTY,
  ACCOUNT_WAVES_OTHERS_SENT_TITLE,
  ACCOUNT_WAVES_RECEIVED_EMPTY,
  ACCOUNT_WAVES_YOU_CREATED_TITLE,
  parseAccountWavesFilter,
  splitAccountWavesByStarter,
} from "@/core/accountLists";
import {
  demoBundledThumbForPhotoId,
  demoInboxBuildEnabled,
  demoWaveThumbMine,
  demoWaveThumbTheirs,
  isDemoPhotoId,
  mergeDemoInboxWaves,
} from "@/core/demoInbox";
import type { Wave } from "@/core/types";
import { sceneFor } from "@/data/scenes";
import { dedupeWavesByPhotoPair, sortWaves } from "@/core/waves";
import { useAppState } from "@/state/AppState";

function waveThumb(wave: Wave, side: "mine" | "theirs") {
  const photoId = side === "mine" ? wave.mine.photoId : wave.theirs.photoId;
  const uri = side === "mine" ? wave.mine.uri : wave.theirs.uri;
  const bundled =
    demoInboxBuildEnabled() && isDemoPhotoId(photoId)
      ? side === "mine"
        ? (demoWaveThumbMine(wave) ?? demoBundledThumbForPhotoId(photoId))
        : (demoWaveThumbTheirs(wave) ?? demoBundledThumbForPhotoId(photoId))
      : null;
  if (bundled) {
    return { uri: null, localSource: bundled };
  }
  return {
    uri,
    ownPhotoId: uri ? undefined : photoId,
  };
}

function WaveRows({
  waves,
  onOpen,
}: {
  waves: readonly Wave[];
  onOpen: (wave: Wave) => void;
}) {
  return (
    <View style={styles.pairList}>
      {waves.map((wave) => (
        <Pressable
          key={wave.id}
          onPress={() => onOpen(wave)}
          accessibilityRole="button"
          accessibilityLabel="Open Wave pair"
          style={styles.pairRow}
        >
          <View style={styles.pairThumbs}>
            <Photo {...waveThumb(wave, "mine")} style={styles.pairThumb} quiet />
            <Photo {...waveThumb(wave, "theirs")} style={styles.pairThumb} quiet />
          </View>
          <Txt tone="secondary" style={{ marginLeft: "auto" }}>
            Open
          </Txt>
        </Pressable>
      ))}
    </View>
  );
}

const SECTION_HINT_CREATED =
  "Their Ripple came first — you waved back to make the match.";
const SECTION_HINT_RECEIVED = "You offered the Ripple first — they waved back.";

export default function AccountYourWavesScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ filter?: string }>();
  const filter = parseAccountWavesFilter(params.filter);
  const { waves } = useAppState();

  const { wavesYouCreated, wavesOthersSentYou } = useMemo(() => {
    const merged = demoInboxBuildEnabled()
      ? dedupeWavesByPhotoPair(mergeDemoInboxWaves(waves))
      : dedupeWavesByPhotoPair(sortWaves(waves));
    return splitAccountWavesByStarter(merged);
  }, [waves]);

  const list = filter === "received" ? wavesOthersSentYou : wavesYouCreated;
  const title =
    filter === "received"
      ? ACCOUNT_WAVES_OTHERS_SENT_TITLE
      : ACCOUNT_WAVES_YOU_CREATED_TITLE;
  const hint = filter === "received" ? SECTION_HINT_RECEIVED : SECTION_HINT_CREATED;
  const emptyCopy =
    filter === "received" ? ACCOUNT_WAVES_RECEIVED_EMPTY : ACCOUNT_WAVES_CREATED_EMPTY;

  const openWave = (wave: Wave) => {
    router.push({ pathname: "/wave/[id]", params: { id: wave.id, from: "account" } });
  };

  return (
    <Screen scroll scene={sceneFor.account}>
      <Header />
      <Frost kind="card" style={styles.card} contentStyle={styles.cardPad}>
        <Txt variant="title">{title}</Txt>
        <Txt tone="secondary" style={styles.hint}>
          {hint}
        </Txt>
        {list.length === 0 ? (
          <Txt tone="secondary" style={styles.empty}>
            {emptyCopy}
          </Txt>
        ) : (
          <View style={{ marginTop: 12 }}>
            <WaveRows waves={list} onOpen={openWave} />
          </View>
        )}
      </Frost>
    </Screen>
  );
}