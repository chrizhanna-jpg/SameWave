/**
 * Integration: wipe a user on Neon test branch / local DB.
 * Skips when DATABASE_URL is unset. Never point at production.
 *
 * Clerk is mocked — we assert the callback receives the auth id.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";

const databaseUrl = process.env.DATABASE_URL?.trim() ?? "";

test("deleteUserAccount removes photos, echoes, push tokens; calls Clerk delete", async (t) => {
  if (!databaseUrl) {
    t.skip("DATABASE_URL unset — set to Neon br-ancient-pine-aqwxwgt2 or local");
    return;
  }
  if (/prod|production/i.test(databaseUrl) && !/ancient-pine|localhost|127\.0\.0\.1/i.test(databaseUrl)) {
    t.skip("Refusing DATABASE_URL that looks like production");
    return;
  }

  const { db, echoesTable, photosTable, pushTokensTable, usersTable } =
    await import("@workspace/db");
  const { eq } = await import("drizzle-orm");
  const { deleteUserAccount } = await import("./deleteAccount");

  const authId = `user_test_delete_${randomUUID().replace(/-/g, "").slice(0, 16)}`;
  const [user] = await db
    .insert(usersTable)
    .values({ authId, deviceId: null, countryCode: "GB" })
    .returning({ id: usersTable.id });
  assert.ok(user?.id);

  const [photo] = await db
    .insert(photosTable)
    .values({
      userId: user.id,
      bytesBase64: null,
      mimeType: "image/jpeg",
      theme: "test",
      countryCode: "GB",
      captureCountryCode: "GB",
    })
    .returning({ id: photosTable.id });
  assert.ok(photo?.id);

  // Second user + photo so we can form an echo pair, then confirm cascade.
  const authIdB = `user_test_delete_b_${randomUUID().replace(/-/g, "").slice(0, 12)}`;
  const [userB] = await db
    .insert(usersTable)
    .values({ authId: authIdB, deviceId: null, countryCode: "FR" })
    .returning({ id: usersTable.id });
  assert.ok(userB?.id);
  const [photoB] = await db
    .insert(photosTable)
    .values({
      userId: userB.id,
      bytesBase64: null,
      mimeType: "image/jpeg",
      theme: "test",
      countryCode: "FR",
      captureCountryCode: "FR",
    })
    .returning({ id: photosTable.id });
  assert.ok(photoB?.id);

  const [lowId, highId] =
    photo.id < photoB.id ? [photo.id, photoB.id] : [photoB.id, photo.id];
  const [lowUser, highUser] =
    photo.id < photoB.id ? [user.id, userB.id] : [userB.id, user.id];

  const [echo] = await db
    .insert(echoesTable)
    .values({
      photoLowId: lowId,
      photoHighId: highId,
      userLowId: lowUser,
      userHighId: highUser,
      theme: "test",
      state: "pending",
      pendingFromUserId: user.id,
    })
    .returning({ id: echoesTable.id });
  assert.ok(echo?.id);

  await db.insert(pushTokensTable).values({
    userId: user.id,
    expoToken: `ExponentPushToken[test-delete-${randomUUID().slice(0, 8)}]`,
    platform: "android",
  });

  let clerkAuthId: string | null = null;
  const result = await deleteUserAccount({
    userId: user.id,
    authId,
    deleteClerkUser: async (id) => {
      clerkAuthId = id;
    },
  });

  assert.equal(result.photoCount, 1);
  assert.equal(result.clerkDeleted, true);
  assert.equal(clerkAuthId, authId);

  const usersLeft = await db
    .select({ id: usersTable.id })
    .from(usersTable)
    .where(eq(usersTable.id, user.id));
  assert.equal(usersLeft.length, 0);

  const photosLeft = await db
    .select({ id: photosTable.id })
    .from(photosTable)
    .where(eq(photosTable.id, photo.id));
  assert.equal(photosLeft.length, 0);

  const echoesLeft = await db
    .select({ id: echoesTable.id })
    .from(echoesTable)
    .where(eq(echoesTable.id, echo.id));
  assert.equal(echoesLeft.length, 0);

  const tokensLeft = await db
    .select({ id: pushTokensTable.id })
    .from(pushTokensTable)
    .where(eq(pushTokensTable.userId, user.id));
  assert.equal(tokensLeft.length, 0);

  // Cleanup partner user left behind.
  await db.delete(usersTable).where(eq(usersTable.id, userB.id));
});
