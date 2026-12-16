/**
 * Blank home country must not block tabs; Planet asks on first visit.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { signedInGatePath } from "../core/authGate";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

test("signedInGatePath never routes to /country", () => {
  assert.equal(signedInGatePath({ ready: true, country: "needed" }), "/home");
  assert.equal(signedInGatePath({ ready: true, country: "known" }), "/home");
  assert.equal(signedInGatePath({ ready: true, country: "checking" }), "/starting");
});

test("inApp gate allows signed-in users while home country is blank", () => {
  const layout = readFileSync(path.join(root, "app/_layout.tsx"), "utf8");
  assert.match(layout, /const inApp = uiShots \|\| \(signedIn && !starting\)/);
  assert.doesNotMatch(layout, /country === "known"/);
});

test("boot marks country known when /users/me has no countryCode", () => {
  const appState = readFileSync(path.join(root, "state/AppState.tsx"), "utf8");
  assert.match(appState, /country: "known"/);
  assert.match(appState, /countryCode: fromServer \?\? null/);
  assert.doesNotMatch(
    appState,
    /current\.country === "checking" \? \{ \.\.\.current, country: "needed" \}/,
  );
});

test("Planet tab prompts for home country when profile has none", () => {
  const map = readFileSync(path.join(root, "app/(tabs)/map.tsx"), "utf8");
  assert.match(map, /if \(!countryCode\) setCountryPromptOpen\(true\)/);
  assert.match(map, /CountryPicker/);
  assert.match(map, /focusCountry/);
  assert.match(map, /markPlanetHomeFocusDone/);
});

test("legacy /country route redirects instead of rendering picker", () => {
  const country = readFileSync(path.join(root, "app/country.tsx"), "utf8");
  assert.match(country, /signedInGatePath/);
  assert.match(country, /session\.status !== "signedIn"/);
  assert.doesNotMatch(country, /CountryPicker/);
});

test("Change country screen bounds CountryPicker height", () => {
  const screen = readFileSync(path.join(root, "app/change-country.tsx"), "utf8");
  assert.match(screen, /pickerHeight/);
  assert.match(screen, /height: pickerHeight/);
});

test("WorldMap exposes one-shot focusCountry without resetting framedFor", () => {
  const worldMap = readFileSync(path.join(root, "components/WorldMap.tsx"), "utf8");
  assert.match(worldMap, /export type WorldMapHandle/);
  assert.match(worldMap, /focusCountry/);
  assert.match(worldMap, /useImperativeHandle/);
  assert.match(worldMap, /framedFor\.current === key/);
});