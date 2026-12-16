/**
 * Dynamic Expo config: derives expo-router `origin` from your API env.
 * Static fields stay in app.json.
 *
 * On EAS, set File env var GOOGLE_SERVICES_JSON (dev/preview/prod). Locally,
 * fall back to ./google-services.json (gitignored).
 */
const appJson = require("./app.json");

module.exports = () => {
  const domain = process.env.EXPO_PUBLIC_DOMAIN?.trim();
  const apiUrl = process.env.EXPO_PUBLIC_API_URL?.trim()?.replace(/\/+$/, "");
  const origin =
    process.env.EXPO_PUBLIC_APP_ORIGIN?.trim()?.replace(/\/+$/, "") ||
    apiUrl ||
    (domain
      ? `https://${domain.replace(/^https?:\/\//, "").replace(/\/$/, "")}`
      : "http://127.0.0.1:8081");

  const plugins = (appJson.expo.plugins ?? []).map((entry) => {
    if (Array.isArray(entry) && entry[0] === "expo-router") {
      return ["expo-router", { ...(entry[1] ?? {}), origin }];
    }
    return entry;
  });

  // Stock Expo Go only loads EAS updates whose runtime is `exposdk:<sdk>` (sdkVersion
  // policy). The default app.json `appVersion` runtime (1.3.24) targets Play/APK builds.
  const expoGoUpdate = process.env.EAS_EXPO_GO_UPDATE === "1";

  return {
    ...appJson.expo,
    runtimeVersion: expoGoUpdate
      ? { policy: "sdkVersion" }
      : appJson.expo.runtimeVersion,
    plugins,
    android: {
      ...appJson.expo.android,
      googleServicesFile:
        process.env.GOOGLE_SERVICES_JSON ?? "./google-services.json",
    },
  };
};
