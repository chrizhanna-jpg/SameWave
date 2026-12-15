import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, it, test } from "node:test";
import { sql } from "drizzle-orm";
import { randomUUID } from "node:crypto";

import {
  DIRECT_CANDIDATE_IMAGES_HEADER,
  relativePhotoImagePath,
  resolveMatchCandidatePhotoUri,
  wantsDirectCandidateImages,
} from "./matchCandidateImageUri";
import { publicObjectUrl, resetR2ForTests } from "./r2PhotoStore";
import { stockPhotoCdnUrl } from "./stockPhotoCdn";

const ENV_KEYS = [
  "R2_ACCOUNT_ID",
  "R2_ACCESS_KEY_ID",
  "R2_SECRET_ACCESS_KEY",
  "R2_BUCKET",
  "R2_PUBLIC_BASE_URL",
] as const;

const savedEnv: Record<string, string | undefined> = {};

function rememberEnv(): void {
  for (const key of ENV_KEYS) savedEnv[key] = process.env[key];
}

function restoreEnv(): void {
  for (const key of ENV_KEYS) {
    if (savedEnv[key] === undefined) delete process.env[key];
    else process.env[key] = savedEnv[key];
  }
  resetR2ForTests();
}

function fillR2Env(): void {
  process.env.R2_ACCOUNT_ID = "acct";
  process.env.R2_ACCESS_KEY_ID = "key";
  process.env.R2_SECRET_ACCESS_KEY = "secret";
  process.env.R2_BUCKET = "samewave-photos";
  process.env.R2_PUBLIC_BASE_URL = "https://pub-example.r2.dev/";
}

/** Copy of artifacts/same-same/core/matchDeck.ts isStockOrDemoCandidate (main). */
function isStockOrDemoCandidate(candidate: { id: string; uri: string }): boolean {
  const STOCK_ID = /^(stock_|atlas_global_seed_)/i;
  const id = candidate.id.trim();
  if (STOCK_ID.test(id)) return true;
  if (/^https?:\/\//i.test(candidate.uri.trim())) return true;
  return false;
}

describe("wantsDirectCandidateImages", () => {
  it("is false without the header", () => {
    assert.equal(wantsDirectCandidateImages({}), false);
    assert.equal(wantsDirectCandidateImages(undefined), false);
    assert.equal(wantsDirectCandidateImages({ authorization: "Bearer x" }), false);
  });

  it("is true only for exact value 1", () => {
    assert.equal(
      wantsDirectCandidateImages({ [DIRECT_CANDIDATE_IMAGES_HEADER]: "1" }),
      true,
    );
    assert.equal(
      wantsDirectCandidateImages({ "X-SameWave-Direct-Images": "1" }),
      true,
    );
    assert.equal(
      wantsDirectCandidateImages({ [DIRECT_CANDIDATE_IMAGES_HEADER]: "true" }),
      false,
    );
    assert.equal(
      wantsDirectCandidateImages({ [DIRECT_CANDIDATE_IMAGES_HEADER]: ["1", "0"] }),
      true,
    );
  });
});

describe("resolveMatchCandidatePhotoUri", () => {
  afterEach(() => {
    restoreEnv();
  });

  it("(a) no header / directImages false → relative link for R2-backed real photo", () => {
    rememberEnv();
    fillR2Env();
    const photoId = "1734250000000-abc123def456";
    const displayKey = `photos/${photoId}/display`;
    const uri = resolveMatchCandidatePhotoUri({
      photoId,
      directImages: false,
      displayKey,
      originalKey: `photos/${photoId}/original`,
      mimeType: "image/jpeg",
    });
    assert.equal(uri, relativePhotoImagePath(photoId));
    assert.match(uri, /^\/api\/photos\//);
    assert.doesNotMatch(uri, /^https?:\/\//);
    assert.equal(isStockOrDemoCandidate({ id: photoId, uri }), false);
  });

  it("(b) directImages true → R2 https URL when display_key is set", () => {
    rememberEnv();
    fillR2Env();
    const photoId = "1734250000000-abc123def456";
    const displayKey = `photos/${photoId}/display`;
    const uri = resolveMatchCandidatePhotoUri({
      photoId,
      directImages: true,
      displayKey,
      originalKey: null,
      mimeType: "image/jpeg",
    });
    assert.equal(uri, publicObjectUrl(displayKey));
    assert.match(uri, /^https:\/\/pub-example\.r2\.dev\//);
  });

  it("(c) stock CDN unchanged with or without directImages", () => {
    rememberEnv();
    for (const key of ENV_KEYS) delete process.env[key];
    const stockId = "stock_pool_v1_p_1";
    const stockUri = stockPhotoCdnUrl(stockId, 960);
    assert.ok(stockUri);
    assert.match(stockUri!, /^https:\/\/images\.unsplash\.com\//);
    for (const direct of [false, true]) {
      const uri = resolveMatchCandidatePhotoUri({
        photoId: stockId,
        directImages: direct,
        displayKey: "photos/ignored/display",
        originalKey: null,
        mimeType: "image/jpeg",
      });
      assert.equal(uri, stockUri);
      assert.equal(isStockOrDemoCandidate({ id: stockId, uri }), true);
    }
  });

  it("falls back to relative path when R2 off even if directImages true", () => {
    rememberEnv();
    for (const key of ENV_KEYS) delete process.env[key];
    const photoId = "1734250000000-nodef456";
    const uri = resolveMatchCandidatePhotoUri({
      photoId,
      directImages: true,
      displayKey: "photos/x/display",
      originalKey: null,
      mimeType: "image/jpeg",
    });
    assert.equal(uri, relativePhotoImagePath(photoId));
  });
});

test("CORS allows X-SameWave-Direct-Images", () => {
  const appPaths = [
    path.resolve(process.cwd(), "src/app.ts"),
    path.resolve(process.cwd(), "artifacts/api-server/src/app.ts"),
  ];
  let appSource: string | null = null;
  for (const appPath of appPaths) {
    try {
      appSource = readFileSync(appPath, "utf8");
      break;
    } catch {
      /* try next root */
    }
  }
  assert.ok(appSource, "src/app.ts not found from api-server cwd");
  assert.match(appSource, /X-SameWave-Direct-Images/);
});

const databaseUrl = process.env.DATABASE_URL?.trim() ?? "";

test("cross-account: viewer B can see uploader A photo uri modes (integration)", async (t) => {
  if (!databaseUrl) {
    t.skip("DATABASE_URL unset — local docker or Neon test branch only");
    return;
  }
  if (/prod|production/i.test(databaseUrl) && !/ancient-pine|localhost|127\.0\.0\.1/i.test(databaseUrl)) {
    t.skip("Refusing DATABASE_URL that looks like production");
    return;
  }

  rememberEnv();
  fillR2Env();

  const { db, photosTable, usersTable } = await import("@workspace/db");

  const authA = `user_test_cand_a_${randomUUID().replace(/-/g, "").slice(0, 12)}`;
  const authB = `user_test_cand_b_${randomUUID().replace(/-/g, "").slice(0, 12)}`;
  const [userA] = await db
    .insert(usersTable)
    .values({ authId: authA, deviceId: `dev-a-${randomUUID().slice(0, 8)}`, countryCode: "GB" })
    .returning({ id: usersTable.id });
  const [userB] = await db
    .insert(usersTable)
    .values({ authId: authB, deviceId: `dev-b-${randomUUID().slice(0, 8)}`, countryCode: "GB" })
    .returning({ id: usersTable.id });
  assert.ok(userA?.id && userB?.id);

  const photoIdA = `${Date.now()}-${randomUUID().replace(/-/g, "").slice(0, 12)}`;
  const displayKey = `photos/${photoIdA}/display`;

  t.after(async () => {
    await db.execute(sql`DELETE FROM photos WHERE id IN (${photoIdA})`);
    await db.execute(sql`DELETE FROM users WHERE id IN (${userA.id}, ${userB.id})`);
    restoreEnv();
  });

  await db.insert(photosTable).values({
    id: photoIdA,
    userId: userA.id,
    bytesBase64: null,
    mimeType: "image/jpeg",
    theme: "pets",
    emotion: "joy",
    countryCode: "GB",
    captureCountryCode: "GB",
    displayKey,
    originalKey: `photos/${photoIdA}/original`,
    status: "active",
    tags: ["cute"],
    subjects: ["puppy"],
  });

  const rows = await db.execute(sql`
    SELECT p.id::text AS id,
           p.display_key AS "displayKey",
           p.original_key AS "originalKey",
           p.mime_type AS "mimeType"
    FROM photos p
    WHERE p.user_id = ${userA.id}
      AND p.theme = 'pets'
      AND p.emotion = 'joy'
      AND p.status = 'active'
      AND p.user_id <> ${userB.id}
    LIMIT 1
  `);
  assert.equal(rows.rows.length, 1);
  const row = rows.rows[0] as Record<string, unknown>;

  const withoutHeader = resolveMatchCandidatePhotoUri({
    photoId: String(row.id),
    directImages: false,
    displayKey: (row.displayKey as string | null) ?? null,
    originalKey: (row.originalKey as string | null) ?? null,
    mimeType: (row.mimeType as string | null) ?? null,
  });
  const withHeader = resolveMatchCandidatePhotoUri({
    photoId: String(row.id),
    directImages: true,
    displayKey: (row.displayKey as string | null) ?? null,
    originalKey: (row.originalKey as string | null) ?? null,
    mimeType: (row.mimeType as string | null) ?? null,
  });

  assert.equal(withoutHeader, relativePhotoImagePath(photoIdA));
  assert.equal(isStockOrDemoCandidate({ id: photoIdA, uri: withoutHeader }), false);
  assert.match(withHeader, /^https:\/\/pub-example\.r2\.dev\//);
});