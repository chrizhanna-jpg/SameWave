/**
 * GET /echoes/mine startedByMe + photo ownership against local/test Postgres.
 * Skips when DATABASE_URL is unset. Never point at production.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";

import {
  startedByMeFromVoteRows,
  viewerOwnsLowPhoto,
} from "../lib/echoViewer";

const databaseUrl = process.env.DATABASE_URL?.trim() ?? "";

function refuseProdUrl(url: string): boolean {
  return (
    /prod|production|old-mountain|fragrant-sky/i.test(url) &&
    !/ancient-pine|aqwxwgt2|gentle-surf-aqneew78|localhost|127\.0\.0\.1/i.test(url)
  );
}

async function loadMineRow(
  db: { execute: (q: unknown) => Promise<{ rows: Array<Record<string, unknown>> }> },
  sql: typeof import("drizzle-orm").sql,
  echoId: string,
  userId: string,
) {
  const rows = await db.execute(sql`
    SELECT
      e.id,
      e.user_low_id AS "userLowId",
      e.user_high_id AS "userHighId",
      e.photo_low_id AS "photoLowId",
      e.photo_high_id AS "photoHighId",
      pl.user_id AS "lowPhotoUserId",
      ph.user_id AS "highPhotoUserId",
      (
        SELECT v.voter_user_id
        FROM votes v
        WHERE v.verdict = 'same'
          AND (
            (v.voter_user_id = pl.user_id AND v.photo_id = e.photo_high_id)
            OR (v.voter_user_id = ph.user_id AND v.photo_id = e.photo_low_id)
          )
        ORDER BY v.created_at ASC
        LIMIT 1
      ) AS "firstRippleUserId",
      (
        SELECT v.created_at
        FROM votes v
        WHERE v.verdict = 'same'
          AND v.voter_user_id = ${userId}
          AND v.photo_id = CASE
            WHEN pl.user_id = ${userId} THEN e.photo_high_id
            ELSE e.photo_low_id
          END
        ORDER BY v.created_at ASC
        LIMIT 1
      ) AS "mySameVoteAt",
      (
        SELECT v.created_at
        FROM votes v
        WHERE v.verdict = 'same'
          AND v.voter_user_id <> ${userId}
          AND v.voter_user_id IN (pl.user_id, ph.user_id)
          AND v.photo_id = CASE
            WHEN pl.user_id = ${userId} THEN e.photo_low_id
            ELSE e.photo_high_id
          END
        ORDER BY v.created_at ASC
        LIMIT 1
      ) AS "theirSameVoteAt"
    FROM echoes e
    JOIN photos pl ON pl.id = e.photo_low_id
    JOIN photos ph ON ph.id = e.photo_high_id
    WHERE e.id = ${echoId}
    LIMIT 1
  `);
  return rows.rows[0];
}

test("GET /echoes/mine SQL: historical respond Wave, swapped owners, both-vote Wave", async (t) => {
  if (!databaseUrl) {
    t.skip("DATABASE_URL unset — local Postgres or Neon test branch only");
    return;
  }
  if (refuseProdUrl(databaseUrl)) {
    t.skip("Refusing DATABASE_URL that looks like production");
    return;
  }

  const { sql } = await import("drizzle-orm");
  const { db, echoesTable, photosTable, usersTable, votesTable } =
    await import("@workspace/db");
  const { eq } = await import("drizzle-orm");

  const tag = randomUUID().replace(/-/g, "").slice(0, 12);
  const [initiator] = await db
    .insert(usersTable)
    .values({
      authId: `user_test_mine_init_${tag}`,
      deviceId: null,
      countryCode: "GB",
    })
    .returning({ id: usersTable.id });
  const [responder] = await db
    .insert(usersTable)
    .values({
      authId: `user_test_mine_resp_${tag}`,
      deviceId: null,
      countryCode: "FR",
    })
    .returning({ id: usersTable.id });
  assert.ok(initiator?.id && responder?.id);

  t.after(async () => {
    await db.delete(usersTable).where(eq(usersTable.id, initiator.id));
    await db.delete(usersTable).where(eq(usersTable.id, responder.id));
  });

  const [photoInit] = await db
    .insert(photosTable)
    .values({
      userId: initiator.id,
      bytesBase64: null,
      mimeType: "image/jpeg",
      theme: "coffee",
      countryCode: "GB",
    })
    .returning({ id: photosTable.id });
  const [photoResp] = await db
    .insert(photosTable)
    .values({
      userId: responder.id,
      bytesBase64: null,
      mimeType: "image/jpeg",
      theme: "coffee",
      countryCode: "FR",
    })
    .returning({ id: photosTable.id });
  assert.ok(photoInit?.id && photoResp?.id);

  const photoLowId = photoInit.id < photoResp.id ? photoInit.id : photoResp.id;
  const photoHighId = photoInit.id < photoResp.id ? photoResp.id : photoInit.id;
  const lowOwner = photoLowId === photoInit.id ? initiator.id : responder.id;
  const highOwner = photoHighId === photoInit.id ? initiator.id : responder.id;

  // Historical inbox-accept shape: only the initiator voted, and denorm
  // user slots are swapped relative to photo owners.
  await db.insert(votesTable).values({
    voterUserId: initiator.id,
    photoId: photoResp.id,
    verdict: "same",
    voterPhotoId: photoInit.id,
    createdAt: new Date("2026-12-01T10:00:00.000Z"),
  });

  const [echo] = await db
    .insert(echoesTable)
    .values({
      photoLowId,
      photoHighId,
      userLowId: highOwner,
      userHighId: lowOwner,
      theme: "coffee",
      state: "mutual",
      pendingFromUserId: null,
      mutualAt: new Date("2026-12-01T12:00:00.000Z"),
    })
    .returning({ id: echoesTable.id });
  assert.ok(echo?.id);

  const initiatorRow = await loadMineRow(db, sql, echo.id, initiator.id);
  const responderRow = await loadMineRow(db, sql, echo.id, responder.id);
  assert.ok(initiatorRow && responderRow);

  assert.equal(
    startedByMeFromVoteRows(
      initiatorRow,
      initiator.id,
      String(initiatorRow.firstRippleUserId ?? ""),
    ),
    true,
  );
  assert.equal(
    startedByMeFromVoteRows(
      responderRow,
      responder.id,
      String(responderRow.firstRippleUserId ?? ""),
    ),
    false,
  );

  assert.equal(viewerOwnsLowPhoto(initiatorRow, initiator.id), photoLowId === photoInit.id);
  assert.equal(viewerOwnsLowPhoto(responderRow, responder.id), photoLowId === photoResp.id);
  const initiatorMinePhoto = viewerOwnsLowPhoto(initiatorRow, initiator.id)
    ? String(initiatorRow.photoLowId)
    : String(initiatorRow.photoHighId);
  const responderMinePhoto = viewerOwnsLowPhoto(responderRow, responder.id)
    ? String(responderRow.photoLowId)
    : String(responderRow.photoHighId);
  assert.equal(initiatorMinePhoto, photoInit.id);
  assert.equal(responderMinePhoto, photoResp.id);

  // New Waves after respond writes the second vote: earliest voter still wins.
  await db.insert(votesTable).values({
    voterUserId: responder.id,
    photoId: photoInit.id,
    verdict: "same",
    voterPhotoId: photoResp.id,
    createdAt: new Date("2026-12-01T11:00:00.000Z"),
  });

  const initiatorBoth = await loadMineRow(db, sql, echo.id, initiator.id);
  const responderBoth = await loadMineRow(db, sql, echo.id, responder.id);
  assert.ok(initiatorBoth && responderBoth);
  assert.equal(
    startedByMeFromVoteRows(
      initiatorBoth,
      initiator.id,
      String(initiatorBoth.firstRippleUserId ?? ""),
    ),
    true,
  );
  assert.equal(
    startedByMeFromVoteRows(
      responderBoth,
      responder.id,
      String(responderBoth.firstRippleUserId ?? ""),
    ),
    false,
  );
});
