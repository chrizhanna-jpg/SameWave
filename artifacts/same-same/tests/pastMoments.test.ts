import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  PAST_MOMENTS_EMPTY,
  pastMomentFromRow,
  pastMomentsFromPayload,
} from "../core/pastMoments";

const here = path.dirname(fileURLToPath(import.meta.url));
const account = readFileSync(path.join(here, "../app/account.tsx"), "utf8");
const pastScreen = readFileSync(path.join(here, "../app/account-past-moments.tsx"), "utf8");
const httpBackend = readFileSync(path.join(here, "../backend/http.ts"), "utf8");
const appState = readFileSync(path.join(here, "../state/AppState.tsx"), "utf8");
const photosRoute = readFileSync(
  path.join(here, "../../api-server/src/routes/photos.ts"),
  "utf8",
);

test("pastMomentsFromPayload parses mine list shape", () => {
  const rows = pastMomentsFromPayload({
    photos: [
      {
        id: "p1",
        createdAt: "2026-11-20T10:00:00.000Z",
        theme: "coffee",
        tags: ["drink"],
        subjects: ["cup"],
        emotion: "calm",
        musicGenre: "classic",
        expiresAt: "2026-11-27T10:00:00.000Z",
        expired: true,
        echoAttached: true,
        waveId: "w1",
      },
      { id: "" },
      null,
    ],
  });
  assert.equal(rows.length, 1);
  assert.equal(rows[0]?.id, "p1");
  assert.equal(rows[0]?.waveId, "w1");
  assert.equal(rows[0]?.expired, true);
  assert.equal(rows[0]?.echoAttached, true);
});

test("pastMomentFromRow rejects blank ids", () => {
  assert.equal(pastMomentFromRow({ id: "  " }), null);
  assert.equal(pastMomentFromRow(null), null);
});

test("Account Past moments menu and screen", () => {
  assert.match(account, /Past moments/);
  assert.match(account, /account-past-moments/);
  assert.match(pastScreen, /PAST_MOMENTS_EMPTY/);
  assert.match(pastScreen, /useSession/);
  assert.match(pastScreen, /accountId/);
  assert.match(pastScreen, /setPastMoments\(null\)/);
  assert.match(pastScreen, /Match again/);
  assert.match(pastScreen, /listPastMoments/);
  assert.match(pastScreen, /reactivatePhoto/);
  assert.match(pastScreen, /ensureRippleForMatch/);
  assert.match(pastScreen, /pathname:\s*"\/match"/);
  assert.match(pastScreen, /photoId:\s*reactivated\.id/);
  assert.equal(
    PAST_MOMENTS_EMPTY,
    "No past moments yet. Photos you send will live here.",
  );
});

test("Match again reactivates before navigating to Match", () => {
  const start = pastScreen.indexOf("const onMatchAgain");
  assert.ok(start >= 0);
  const body = pastScreen.slice(start, start + 1600);
  assert.ok(body.indexOf("reactivatePhoto") < body.indexOf('pathname: "/match"'));
  assert.ok(body.indexOf("ensureRippleForMatch") < body.indexOf('pathname: "/match"'));
});

test("HTTP client wires /photos/mine and reactivate", () => {
  assert.match(httpBackend, /GET", "\/photos\/mine"/);
  assert.match(httpBackend, /skipGetJsonCache/);
  assert.match(httpBackend, /getAccountId/);
  assert.match(httpBackend, /pastMomentsFromPayload/);
  assert.match(httpBackend, /\/photos\/\$\{id\(photoId\)\}\/reactivate/);
});

test("AppState exposes ensureRippleForMatch for Match again", () => {
  assert.match(appState, /ensureRippleForMatch/);
  assert.match(appState, /mergeRipples\(\[ripple\], current\.ripples\)/);
});

test("server mine + reactivate + owner image stay backward compatible", () => {
  assert.match(photosRoute, /router\.get\(\s*"\/photos\/mine"/);
  assert.match(photosRoute, /router\.post\(\s*"\/photos\/:id\/reactivate"/);
  assert.match(photosRoute, /user_id = \$\{user\.id\}/);
});
