import { Tabs } from "expo-router";
import React from "react";

import { TabBar } from "@/components/TabBar";
import { TabBarHeightProvider } from "@/state/TabBarHeight";

/**
 * Bottom nav: Home → Ripple → Waves → Planet.
 * Labels are exact titles below (report if Chris expected "Wave" singular).
 * Route file stays `map` — label only.
 */
export const unstable_settings = {
  // Expo Router 58: prefer `anchor` over deprecated `initialRouteName`.
  anchor: "home",
  initialRouteName: "home",
};

export default function TabsLayout() {
  return (
    <TabBarHeightProvider>
      <Tabs
        tabBar={(props) => <TabBar {...props} />}
        // Required with `anchor: home` so Back / replace to a non-home tab
        // (e.g. Ripple splash after send) does not snap to Home.
        backBehavior="initialRoute"
        // Keep Planet/map (and other tabs) mounted so WorldMap does not lose
        // its layout box / region when leaving the tab (Chris: map not drawing).
        detachInactiveScreens={false}
        screenOptions={{
          headerShown: false,
          sceneStyle: { backgroundColor: "transparent" },
          freezeOnBlur: false,
        }}
      >
        <Tabs.Screen name="home" options={{ title: "Home" }} />
        <Tabs.Screen name="ripple" options={{ title: "Ripple" }} />
        <Tabs.Screen name="waves" options={{ title: "Waves" }} />
        <Tabs.Screen name="map" options={{ title: "Planet" }} />
      </Tabs>
    </TabBarHeightProvider>
  );
}
