import { useRouter } from "expo-router";
import React, { useEffect } from "react";
import { StyleSheet } from "react-native";

import { CountryPicker } from "@/components/CountryPicker";
import { Frost } from "@/components/Frost";
import { Screen } from "@/components/Screen";
import { Waiting } from "@/components/Waiting";
import { previewDiagEnabled } from "@/core/previewBuild";
import { sceneFor } from "@/data/scenes";
import { countryFromLocale } from "@/device/location";
import { useAppState } from "@/state/AppState";
import { space } from "@/theme";

/** Asked once, the first time someone signs in. */
export default function CountryScreen() {
  const router = useRouter();
  const { setCountry, ready, country } = useAppState();

  useEffect(() => {
    if (!ready || country === "checking") {
      router.replace("/starting");
    }
  }, [ready, country, router]);

  if (!ready || country === "checking") {
    return (
      <Waiting
        message="Loading your account…"
        detail="Fetching your profile from SameWave."
        showPreviewDiag={previewDiagEnabled()}
      />
    );
  }

  return (
    <Screen scene={sceneFor.country}>
      <Frost kind="card" style={styles.card} contentStyle={styles.pad}>
        <CountryPicker
          title="Where do you live?"
          initial={countryFromLocale()}
          confirmLabel="Continue"
          onConfirm={setCountry}
        />
      </Frost>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { marginTop: space.xl },
  pad: { paddingHorizontal: space.lg, paddingVertical: space.lg },
});
