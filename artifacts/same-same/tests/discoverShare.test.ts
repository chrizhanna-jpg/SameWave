import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  canShareDiscoverPhotos,
  discoverShareMessage,
  isShareCancelError,
} from "../core/discoverShare";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

test("discoverShareMessage is kinship text only — no names or GPS", () => {
  const msg = discoverShareMessage({
    headline: "Same day, same planet",
    placeNote: "Both in Europe",
    facts: "15 Jun · France · Italy",
  });
  assert.match(msg, /Same day, same planet/);
  assert.match(msg, /Both in Europe/);
  assert.match(msg, /SameWave/);
  assert.doesNotMatch(msg, /\bYou\b|\bThem\b|@|account|latitude|longitude|GPS/i);
});

test("canShareDiscoverPhotos needs at least one uri", () => {
  assert.equal(canShareDiscoverPhotos(null, null), false);
  assert.equal(canShareDiscoverPhotos("file://a.jpg", null), true);
  assert.equal(canShareDiscoverPhotos(null, "https://x/b.jpg"), true);
});

test("isShareCancelError recognises cancel/dismiss", () => {
  assert.equal(isShareCancelError({ message: "User did not share" }), false);
  assert.equal(isShareCancelError({ message: "Share canceled" }), true);
  assert.equal(isShareCancelError({ message: "dismissed" }), true);
  assert.equal(isShareCancelError(null), false);
});

test("Wave Discover hosts share control and off-screen share card", () => {
  const wave = readFileSync(path.join(root, "app/wave/[id].tsx"), "utf8");
  assert.match(wave, /Share discovery/);
  assert.match(wave, /onShareDiscover/);
  assert.match(wave, /DiscoverShareCard/);
  assert.match(wave, /shareDiscoverCard/);
  assert.match(wave, /accessibilityLabel="Share discovery"/);
  assert.match(wave, /name="share"/);
});

test("discover share uses view-shot + expo-sharing with text fallback", () => {
  const device = readFileSync(path.join(root, "device/discoverShare.ts"), "utf8");
  assert.match(device, /react-native-view-shot/);
  assert.match(device, /expo-sharing/);
  assert.match(device, /Sharing\.shareAsync/);
  assert.match(device, /Share\.share/);
  assert.match(device, /cacheDirectory|deleteAsync/);
  assert.match(device, /canShareDiscoverPhotos/);
});

test("Terms include Sharing Wave discoveries section", () => {
  const legal = readFileSync(path.join(root, "../api-server/src/routes/legal.ts"), "utf8");
  assert.match(legal, /Sharing Wave discoveries/);
  assert.match(legal, /photo taken by the other person/);
  assert.match(legal, /does not include your name, account details or exact location/);
  assert.match(legal, /delete it from your moments/);
  assert.match(legal, /Last updated: 3 December 2026/);
});

test("Account past moments can delete a contributed photo", () => {
  const account = readFileSync(path.join(root, "app/account.tsx"), "utf8");
  assert.match(account, /deletePhoto/);
  assert.match(account, /Delete this Ripple|Past moments/);
});
