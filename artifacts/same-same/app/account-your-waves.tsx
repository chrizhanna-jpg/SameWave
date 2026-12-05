import { useRouter } from "expo-router";
import React from "react";
import { Pressable, View } from "react-native";

import { accountListStyles as styles } from "@/components/account/styles";
import { Frost } from "@/components/Frost";
import { Header } from "@/components/Header";
import { Photo } from "@/components/Photo";
import { Screen } from "@/components/Screen";
import { Txt } from "@/components/Txt";
import { sceneFor } from "@/data/scenes";
import { useAppState } from "@/state/AppState";

export default function AccountYourWavesScreen() {
  const router = useRouter();
  const { waves } = useAppState();

  return (
    <Screen scroll scene={sceneFor.account}>
      <Header />
      <Frost kind="card" style={styles.card} contentStyle={styles.cardPad}>
        <Txt variant="title">Your Waves</Txt>
        {waves.length === 0 ? (
          <Txt tone="secondary" style={styles.empty}>
            When a Ripple finds a match, the pair lives here.
          </Txt>
        ) : (
          <View style={styles.pairList}>
            {waves.map((wave) => (
              <Pressable
                key={wave.id}
                onPress={() =>
                  router.push({ pathname: "/wave/[id]", params: { id: wave.id, from: "account" } })
                }
                accessibilityRole="button"
                accessibilityLabel="Open Wave pair"
                style={styles.pairRow}
              >
                <View style={styles.pairThumbs}>
                  <Photo
                    uri={wave.mine.uri}
                    ownPhotoId={wave.mine.photoId}
                    style={styles.pairThumb}
                  />
                  <Photo uri={wave.theirs.uri} style={styles.pairThumb} />
                </View>
                <Txt tone="secondary" style={{ marginLeft: "auto" }}>
                  Open
                </Txt>
              </Pressable>
            ))}
          </View>
        )}
      </Frost>
    </Screen>
  );
}