/**
 * Undo Wave demotion against Neon test branch only.
 * Skips when DATABASE_URL is unset. Never point at production.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";

const databaseUrl = process.env.DATABASE_URL?.trim() ?? "";

test("undo Wave demotes mutual → pending and keeps the echo row", async (t) => {
  if (!databaseUrl) {
    t.skip("DATABASE_URL unset — set to Neon br-ancient-pine-aqwxwgt2 or local");
    return;
  }
  if (
    /prod|production/i.test(databaseUrl) &&
    !/ancient-pine|aqwxwgt2|localhost|127\.0\.0\.1|gentle-surf-aqneew78/i.test(
      databaseUrl,
    )
  ) {
    t.skip("Refusing DATABASE_URL that looks like production");
    return;
  }

  const { and, eq } = await import("drizzle-orm");
  const { db, echoesTable, photosTable, usersTable, votesTable } =
    await import("@workspace/db");

  const tag = randomUUID().replace(/-/g, "").slice(0, 12);
  const [userA] = await db
    .insert(usersTable)
    .values({
      authId: `user_test_undo_a_${tag}`,
      deviceId: null,
      countryCode: "GB",
    })
    .returning({ id: usersTable.id });
  const [userB] = await db
    .insert(usersTable)
    .values({
      authId: `user_test_undo_b_${tag}`,
      deviceId: null,
      countryCode: "FR",
    })
    .returning({ id: usersTable.id });
  assert.ok(userA?.id && userB?.id);

  const [photoA] = await db
    .insert(photosTable)
    .values({
      userId: userA.id,
      bytesBase64: null,
      mimeType: "image/jpeg",
      theme: "coffee",
      countryCode: "GB",
      captureCountryCode: "GB",
    })
    .returning({ id: photosTable.id });
  const [photoB] = await db
    .insert(photosTable)
    .values({
      userId: userB.id,
      bytesBase64: null,
      mimeType: "image/jpeg",
      theme: "coffee",
      countryCode: "FR",
      captureCountryCode: "FR",
    })
    .returning({ id: photosTable.id });
  assert.ok(photoA?.id && photoB?.id);

  const [lowId, highId] =
    photoA.id < photoB.id ? [photoA.id, photoB.id] : [photoB.id, photoA.id];
  const [lowUser, highUser] =
    photoA.id < photoB.id ? [userA.id, userB.id] : [userB.id, userA.id];

  // Offerer B waved on A's photo; only B has a standing vote (inbox accept path).
  await db.insert(votesTable).values({
    voterUserId: userB.id,
    photoId: photoA.id,
    verdict: "same",
    voterPhotoId: photoB.id,
  });

  const [echo] = await db
    .insert(echoesTable)
    .values({
      photoLowId: lowId,
      photoHighId: highId,
      userLowId: lowUser,
      userHighId: highUser,
      theme: "coffee",
      state: "mutual",
      pendingFromUserId: null,
      mutualAt: new Date(),
    })
    .returning({ id: echoesTable.id });
  assert.ok(echo?.id);

  // Acceptor A undoes — same demotion as POST /echoes/:id/undo.
  const offererId = userB.id;
  const acceptorId = userA.id;
  const myPhotoId = photoA.id;
  const theirPhotoId = photoB.id;

  const otherOnMine = await db
    .select({ id: votesTable.id })
    .from(votesTable)
    .where(
      and(
        eq(votesTable.voterUserId, offererId),
        eq(votesTable.photoId, myPhotoId),
        eq(votesTable.verdict, "same"),
      ),
    )
    .limit(1);
  assert.equal(otherOnMine.length, 1);

  await db
    .delete(votesTable)
    .where(
      and(
        eq(votesTable.voterUserId, acceptorId),
        eq(votesTable.photoId, theirPhotoId),
        eq(votesTable.verdict, "same"),
      ),
    );

  await db
    .update(echoesTable)
    .set({
      state: "pending",
      pendingFromUserId: offererId,
      mutualAt: null,
    })
    .where(eq(echoesTable.id, echo.id));

  const [after] = await db
    .select({
      state: echoesTable.state,
      pendingFromUserId: echoesTable.pendingFromUserId,
      mutualAt: echoesTable.mutualAt,
    })
    .from(echoesTable)
    .where(eq(echoesTable.id, echo.id));
  assert.ok(after);
  assert.equal(after.state, "pending");
  assert.equal(after.pendingFromUserId, offererId);
  assert.equal(after.mutualAt, null);

  // Cleanup (cascade photos / echoes / votes).
  await db.delete(usersTable).where(eq(usersTable.id, userA.id));
  await db.delete(usersTable).where(eq(usersTable.id, userB.id));
});
