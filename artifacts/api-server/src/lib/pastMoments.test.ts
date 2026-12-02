import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { expiredIdsNotInEchoes } from "./echoPhotoRetention";
import {
  isPastMomentEligible,
  mapPastMomentRow,
  ownerOrFreshImageVisible,
} from "./pastMoments";

const here = path.dirname(fileURLToPath(import.meta.url));
const photosRoute = readFileSync(path.join(here, "../routes/photos.ts"), "utf8");
const myJourney = readFileSync(path.join(here, "./myJourney.ts"), "utf8");

const now = new Date("2026-12-02T12:00:00.000Z");

test("past moment eligibility keeps active non-expired", () => {
  assert.equal(
    isPastMomentEligible(
      { status: "active", expiresAt: "2026-12-09T00:00:00.000Z", echoAttached: false },
      now,
    ),
    true,
  );
});

test("past moment eligibility drops expired without echo", () => {
  assert.equal(
    isPastMomentEligible(
      { status: "active", expiresAt: "2026-11-01T00:00:00.000Z", echoAttached: false },
      now,
    ),
    false,
  );
});

test("past moment eligibility keeps echo-attached after expiry", () => {
  assert.equal(
    isPastMomentEligible(
      { status: "active", expiresAt: "2026-11-01T00:00:00.000Z", echoAttached: true },
      now,
    ),
    true,
  );
});

test("owner can load own expired image; stranger cannot", () => {
  assert.equal(
    ownerOrFreshImageVisible({
      status: "active",
      reportCount: 0,
      expiresAt: "2026-11-01T00:00:00.000Z",
      isOwner: true,
      now,
    }),
    true,
  );
  assert.equal(
    ownerOrFreshImageVisible({
      status: "active",
      reportCount: 0,
      expiresAt: "2026-11-01T00:00:00.000Z",
      isOwner: false,
      now,
    }),
    false,
  );
});

test("mapPastMomentRow shapes mine list DTO", () => {
  const row = mapPastMomentRow(
    {
      id: "photo-1",
      created_at: "2026-11-20T10:00:00.000Z",
      theme: "coffee",
      tags: ["drink"],
      subjects: ["cup"],
      emotion: "calm",
      music_genre: "classic",
      expires_at: "2026-11-27T10:00:00.000Z",
      echo_attached: true,
      wave_id: "echo-9",
    },
    now,
  );
  assert.ok(row);
  assert.equal(row!.id, "photo-1");
  assert.equal(row!.expired, true);
  assert.equal(row!.echoAttached, true);
  assert.equal(row!.waveId, "echo-9");
  assert.equal(row!.theme, "coffee");
  assert.deepEqual(row!.tags, ["drink"]);
});

test("purge helper skips echo-attached expired ids", () => {
  assert.deepEqual(expiredIdsNotInEchoes(["a", "b", "c"], ["b"]), ["a", "c"]);
  assert.deepEqual(expiredIdsNotInEchoes(["a"], ["a"]), []);
});

test("GET /photos/mine route exists and is auth-gated", () => {
  assert.match(photosRoute, /router\.get\(\s*"\/photos\/mine"/);
  const mineStart = photosRoute.indexOf('router.get("/photos/mine"');
  assert.ok(mineStart >= 0);
  const mineSlice = photosRoute.slice(mineStart, mineStart + 900);
  assert.match(mineSlice, /resolveUserFromRequest/);
  assert.match(mineSlice, /status\(401\)/);
  assert.match(mineSlice, /fetchPastMomentRows|pastMoments/);
});

test("GET /photos/my-journey remains auth-gated with matches shape", () => {
  assert.match(photosRoute, /router\.get\(\s*"\/photos\/my-journey"/);
  const start = photosRoute.indexOf('router.get("/photos/my-journey"');
  const slice = photosRoute.slice(start, start + 600);
  assert.match(slice, /resolveUserFromRequest/);
  assert.match(slice, /status\(401\)/);
  assert.match(slice, /fetchMyJourneyRows/);
  assert.match(slice, /res\.json\(\{\s*matches\s*\}\)/);
  assert.match(myJourney, /export type JourneyMatchRow/);
  assert.match(myJourney, /theirPhotoActive/);
  assert.match(myJourney, /myPhotoActive/);
});

test("reactivate extends expiresAt and clears seen photos", () => {
  const start = photosRoute.indexOf('router.post("/photos/:id/reactivate"');
  assert.ok(start >= 0);
  const slice = photosRoute.slice(start, start + 2800);
  assert.match(slice, /expiresAt:\s*new Date\(Date\.now\(\) \+ getPhotoRetentionMs\(\)\)/);
  assert.match(slice, /status:\s*"active"/);
  assert.match(slice, /delete\(seenPhotosTable\)/);
  assert.match(slice, /reactivated:\s*true/);
});

test("candidates SQL still excludes expired photos", () => {
  assert.match(
    photosRoute,
    /AND \(p\.expires_at IS NULL OR p\.expires_at > now\(\)\)/,
  );
});

test("owner image path allows expired own photos", () => {
  const imageStart = photosRoute.indexOf('router.get("/photos/:id/image"');
  assert.ok(imageStart >= 0);
  const imageSlice = photosRoute.slice(imageStart, imageStart + 5500);
  assert.match(imageSlice, /user_id = \$\{user\.id\}/);
  assert.match(
    imageSlice,
    /user_id = \$\{user\.id\}\s*OR expires_at IS NULL\s*OR expires_at > now\(\)/,
  );
});
