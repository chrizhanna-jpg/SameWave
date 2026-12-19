import { useRouter } from "expo-router";
import React from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";

import { CountryPicker } from "@/components/CountryPicker";
import { Frost } from "@/components/Frost";
import { Header } from "@/components/Header";
import { Screen } from "@/components/Screen";
import { sceneFor } from "@/data/scenes";
import { useAppState } from "@/state/AppState";
import { space } from "@/theme";

export default function ChangeCountryScreen() {
  const router = useRouter();
  const { countryCode, setCountry } = useAppState();
  const { height: windowHeight } = useWindowDimensions();
  const pickerHeight = Math.min(520, Math.round(windowHeight * 0.58));
  return (
    <Screen scene={sceneFor.country}>
      <Header />
      <Frost kind="card" style={styles.card} contentStyle={styles.pad}>
        <View style={{ height: pickerHeight }}>
          <CountryPicker
            title="Your country"
            initial={countryCode}
            confirmLabel="Save"
            onConfirm={async (code) => {
              await setCountry(code);
              router.back();
            }}
          />
        </View>
      </Frost>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { flex: 1, marginTop: space.sm },
  pad: { flex: 1, paddingHorizontal: space.lg, paddingVertical: space.lg },
});
