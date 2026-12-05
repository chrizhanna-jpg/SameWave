import { useRouter } from "expo-router";
import React, { useEffect, useMemo, useState } from "react";
import { Pressable, View } from "react-native";

import { accountListStyles as styles } from "@/components/account/styles";
import { Frost } from "@/components/Frost";
import { Header } from "@/components/Header";
import { Photo } from "@/components/Photo";
import { Screen } from "@/components/Screen";
import { Txt } from "@/components/Txt";
import { buildAccountRippleOffers } from "@/core/accountLists";
import {
  demoInboxBuildEnabled,
  isDemoOfferId,
  mergeDemoInboxOffers,
} from "@/core/demoInbox";
import {
  isPreviewOfferId,
  stripUiShotOfferPad,
  withOptionalSampleOffers,
} from "@/core/sampleOffers";
import { findWaveByPhotos } from "@/core/waves";
import { sceneFor } from "@/data/scenes";
import {
  peekSamplePhotosToggle,
  readSamplePhotosToggle,
  subscribeSamplePhotosToggle,
  testPhotosBuildEnabled,
} from "@/core/testPhotos";
import type { Offer } from "@/core/types";
import { useAppState } from "@/state/AppState";

export default function AccountYourRipplesScreen() {
  const router = useRouter();
  const { offers, waves } = useAppState();
  const [useSampleData, setUseSampleData] = useState(
    () => testPhotosBuildEnabled() && peekSamplePhotosToggle() !== false,
  );

  useEffect(() => {
    if (!testPhotosBuildEnabled()) {
      setUseSampleData(false);
      return;
    }
    void readSamplePhotosToggle().then(setUseSampleData);
    return subscribeSamplePhotosToggle(setUseSampleData);
  }, []);

  const ripples = useMemo(() => {
    const merged = demoInboxBuildEnabled()
      ? mergeDemoInboxOffers(offers)
      : withOptionalSampleOffers(offers, { useSampleData: testPhotosBuildEnabled() && useSampleData });
    return buildAccountRippleOffers(merged, waves);
  }, [offers, waves, useSampleData]);

  const openOffer = (offer: Offer) => {
    if (!isPreviewOfferId(offer.id) && !isDemoOfferId(offer.id)) {
      const mutual = findWaveByPhotos(waves, offer.myPhotoId, offer.theirPhotoId);
      if (mutual) {
        router.push({ pathname: "/wave/[id]", params: { id: mutual.id, from: "account" } });
        return;
      }
    }
    const offerId = stripUiShotOfferPad(offer.id);
    router.push({
      pathname: "/match",
      params: {
        photoId: offer.myPhotoId,
        from: "account",
        stage: "wave",
        offerId,
      },
    });
  };

  return (
    <Screen scroll scene={sceneFor.account}>
      <Header />
      <Frost kind="card" style={styles.card} contentStyle={styles.cardPad}>
        <Txt variant="title">Your Ripples</Txt>
        <Txt tone="secondary" style={styles.hint}>
          Ripples waiting for your reply. Tap one to respond.
        </Txt>
        {ripples.length === 0 ? (
          <Txt tone="secondary" style={styles.empty}>
            When someone Ripples you, the pair waits here until you Wave back or pass.
          </Txt>
        ) : (
          <View style={styles.pairList}>
            {ripples.map((offer) => (
              <Pressable
                key={offer.id}
                onPress={() => openOffer(offer)}
                accessibilityRole="button"
                accessibilityLabel="Open pending Ripple pair"
                style={styles.pairRow}
              >
                <View style={styles.pairThumbs}>
                  <Photo
                    uri={offer.myUri}
                    ownPhotoId={offer.myPhotoId}
                    style={styles.pairThumb}
                  />
                  <Photo uri={offer.theirUri} style={styles.pairThumb} />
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