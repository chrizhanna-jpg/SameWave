import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  PLAY_STORE_HTTPS_URL,
  PLAY_STORE_MARKET_URL,
  PLAY_STORE_PACKAGE,
  UPDATE_BANNER_DEFAULT_MESSAGE,
  parseAndroidUpdateConfig,
  shouldShowUpdateBanner,
  updateBannerMessage,
} from "../core/updateBannerLogic";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

test("shouldShowUpdateBanner when behind and not snoozed", () => {
  assert.equal(
    shouldShowUpdateBanner({
      currentVersionCode: 57,
      latestVersionCode: 58,
      dismissedForVersionCode: null,
    }),
    true,
  );
  assert.equal(
    shouldShowUpdateBanner({
      currentVersionCode: 57,
      latestVersionCode: 57,
      dismissedForVersionCode: null,
    }),
    false,
  );
  assert.equal(
    shouldShowUpdateBanner({
      currentVersionCode: 58,
      latestVersionCode: 57,
      dismissedForVersionCode: null,
    }),
    false,
  );
});

test("dismissal snoozes until higher latestVersionCode", () => {
  assert.equal(
    shouldShowUpdateBanner({
      currentVersionCode: 57,
      latestVersionCode: 58,
      dismissedForVersionCode: 58,
    }),
    false,
  );
  assert.equal(
    shouldShowUpdateBanner({
      currentVersionCode: 57,
      latestVersionCode: 59,
      dismissedForVersionCode: 58,
    }),
    true,
  );
});

test("missing version codes never show banner", () => {
  assert.equal(
    shouldShowUpdateBanner({
      currentVersionCode: null,
      latestVersionCode: 99,
      dismissedForVersionCode: null,
    }),
    false,
  );
  assert.equal(
    shouldShowUpdateBanner({
      currentVersionCode: 57,
      latestVersionCode: null,
      dismissedForVersionCode: null,
    }),
    false,
  );
});

test("parseAndroidUpdateConfig reads app-config android block", () => {
  const parsed = parseAndroidUpdateConfig({
    android: {
      latestVersionCode: 99,
      latestVersionName: "9.9.9",
      updateMessage: "Update me",
      playStoreUrl: PLAY_STORE_HTTPS_URL,
    },
  });
  assert.deepEqual(parsed, {
    latestVersionCode: 99,
    latestVersionName: "9.9.9",
    updateMessage: "Update me",
    playStoreUrl: PLAY_STORE_HTTPS_URL,
  });
  assert.equal(parseAndroidUpdateConfig({}), null);
  assert.equal(parseAndroidUpdateConfig({ android: {} }), null);
});

test("default banner copy and Play Store URLs", () => {
  assert.equal(UPDATE_BANNER_DEFAULT_MESSAGE, "A new version of SameWave is ready");
  assert.equal(PLAY_STORE_PACKAGE, "echo.samewaveripple.app");
  assert.equal(PLAY_STORE_MARKET_URL, "market://details?id=echo.samewaveripple.app");
  assert.match(PLAY_STORE_HTTPS_URL, /play\.google\.com/);
  assert.equal(updateBannerMessage(null), UPDATE_BANNER_DEFAULT_MESSAGE);
  assert.equal(
    updateBannerMessage({ latestVersionCode: 1, updateMessage: " Custom " }),
    "Custom",
  );
});

test("UpdateBanner is wired into root layout and uses expo-application", () => {
  const layout = readFileSync(path.join(root, "app/_layout.tsx"), "utf8");
  assert.match(layout, /UpdateBanner/);
  assert.match(layout, /Non-blocking/);

  const banner = readFileSync(path.join(root, "components/UpdateBanner.tsx"), "utf8");
  assert.match(banner, /updateBannerMessage/);
  assert.match(banner, /openPlayStoreListing/);
  assert.match(banner, /dismissUpdateBanner/);

  const core = readFileSync(path.join(root, "core/updateBanner.ts"), "utf8");
  assert.match(core, /expo-application/);
  assert.match(core, /nativeBuildVersion/);
  assert.match(core, /PLAY_STORE_MARKET_URL/);
  assert.match(core, /fetchAndroidUpdateConfig/);

  const logic = readFileSync(path.join(root, "core/updateBannerLogic.ts"), "utf8");
  assert.match(logic, /market:\/\/details/);

  const pkg = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8")) as {
    dependencies?: Record<string, string>;
  };
  assert.ok(pkg.dependencies?.["expo-application"]);
});
