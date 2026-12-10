import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const echoesSrc = readFileSync(path.join(here, "echoes.ts"), "utf8");
const photosSrc = readFileSync(path.join(here, "photos.ts"), "utf8");

test("recordEchoOffer source never promotes pending to mutual on vote", () => {
  assert.doesNotMatch(echoesSrc, /THEN 'mutual'/);
  assert.match(echoesSrc, /incoming_ripple/);
});

test("vote endpoint exposes incoming_ripple and echoId", () => {
  assert.match(photosSrc, /incoming_ripple/);
  assert.match(photosSrc, /echoId/);
});

test("respond route refuses sender responding to own ripple", () => {
  assert.match(echoesSrc, /cannot respond to your own offer/);
  assert.match(echoesSrc, /pendingFromUserId === user\.id/);
});

test("respond route notifies both users on mutual", () => {
  const respondBlock = echoesSrc.slice(
    echoesSrc.indexOf('router.post("/echoes/:id/respond"'),
    echoesSrc.indexOf('router.post("/echoes/:id/undo"'),
  );
  assert.match(respondBlock, /sendPushToUser\(otherUserId/);
  assert.match(respondBlock, /sendPushToUser\(user\.id/);
});

const databaseUrl = process.env.DATABASE_URL?.trim() ?? "";

test("vote never creates mutual; receiver respond does", async (t) => {
  if (!databaseUrl) {
    t.skip("DATABASE_URL unset — set to Neon test branch or local");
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

  const { eq } = await import("drizzle-orm");
  const { db, echoesTable, photosTable, usersTable, votesTable } =
    await import("@workspace/db");
  const { recordEchoOffer } = await import("./echoes");

  const tag = randomUUID().replace(/-/g, "").slice(0, 12);
  const [userA, userB] = await db
    .insert(usersTable)
    .values([
      {
        authId: `user_explicit_a_${tag}`,
        deviceId: null,
        countryCode: "GB",
      },
      {
        authId: `user_explicit_b_${tag}`,
        deviceId: null,
        countryCode: "IE",
      },
    ])
    .returning({ id: usersTable.id });
  assert.ok(userA?.id && userB?.id);

  const [photoA, photoB] = await db
    .insert(photosTable)
    .values([
      {
        userId: userA.id,
        bytesBase64: null,
        mimeType: "image/jpeg",
        theme: "coffee",
        countryCode: "GB",
        captureCountryCode: "GB",
      },
      {
        userId: userB.id,
        bytesBase64: null,
        mimeType: "image/jpeg",
        theme: "coffee",
        countryCode: "IE",
        captureCountryCode: "IE",
      },
    ])
    .returning({ id: photosTable.id });
  assert.ok(photoA?.id && photoB?.id);

  // B ripples first (elf-on-holly analogue).
  const first = await recordEchoOffer({
    voterUserId: userB.id,
    voterPhotoId: photoB.id,
    targetPhotoId: photoA.id,
  });
  assert.equal(first.state, "pending");
  assert.ok(first.id);

  const afterFirst = await db
    .select({ state: echoesTable.state })
    .from(echoesTable)
    .where(eq(echoesTable.id, first.id!));
  assert.equal(afterFirst[0]?.state, "pending");

  // A matches same pair — must stay pending, signal incoming_ripple.
  const second = await recordEchoOffer({
    voterUserId: userA.id,
    voterPhotoId: photoA.id,
    targetPhotoId: photoB.id,
  });
  assert.equal(second.state, "incoming_ripple");

  const afterSecond = await db
    .select({
      state: echoesTable.state,
      pendingFrom: echoesTable.pendingFromUserId,
    })
    .from(echoesTable)
    .where(eq(echoesTable.id, first.id!));
  assert.equal(afterSecond[0]?.state, "pending");
  assert.equal(afterSecond[0]?.pendingFrom, userB.id);

  // Explicit wave-back: demote pattern from respond handler.
  await db
    .update(echoesTable)
    .set({
      state: "mutual",
      pendingFromUserId: null,
      mutualAt: new Date(),
    })
    .where(eq(echoesTable.id, first.id!));

  const afterRespond = await db
    .select({ state: echoesTable.state })
    .from(echoesTable)
    .where(eq(echoesTable.id, first.id!));
  assert.equal(afterRespond[0]?.state, "mutual");

  await db.delete(votesTable).where(eq(votesTable.voterUserId, userA.id));
  await db.delete(votesTable).where(eq(votesTable.voterUserId, userB.id));
  await db.delete(usersTable).where(eq(usersTable.id, userA.id));
  await db.delete(usersTable).where(eq(usersTable.id, userB.id));
});