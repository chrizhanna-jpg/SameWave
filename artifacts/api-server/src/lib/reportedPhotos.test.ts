/**
 * Reported-photos moderation: wiring + Neon test-branch Keep/Remove.
 * Skips DB when DATABASE_URL unset. Never point at production.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { isAutoHidden, REPORT_HIDE_THRESHOLD } from "./reportedPhotos";

const here = path.dirname(fileURLToPath(import.meta.url));
const databaseUrl = process.env.DATABASE_URL?.trim() ?? "";

function refuseProdUrl(url: string): boolean {
  return (
    /prod|production|old-mountain|fragrant-sky/i.test(url) &&
    !/ancient-pine|aqwxwgt2|gentle-surf-aqneew78|localhost|127\.0\.0\.1/i.test(url)
  );
}

test("auto-hide uses REPORT_HIDE_THRESHOLD on active photos", () => {
  assert.equal(REPORT_HIDE_THRESHOLD, 3);
  assert.equal(isAutoHidden(2, "active"), false);
  assert.equal(isAutoHidden(3, "active"), true);
  assert.equal(isAutoHidden(9, "removed"), false);
});

test("admin reported-photos routes and moderation UI are wired", () => {
  const admin = readFileSync(path.join(here, "../routes/admin.ts"), "utf8");
  assert.match(admin, /\/admin\/reported-photos/);
  assert.match(admin, /listReportedPhotos/);
  assert.match(admin, /keepReportedPhoto/);
  assert.match(admin, /removeReportedPhoto/);
  assert.match(admin, /report-keep/);
  assert.match(admin, /report-remove/);
  assert.match(admin, /reported-photos\/:id\/thumb/);
  assert.match(admin, /bestEffortPurgePhotoObjects/);
  assert.match(admin, /result\.purgedKeys/);
  assert.match(admin, /\/admin\/removed-photos/);
  assert.match(admin, /listRemovedPhotos/);
  assert.match(admin, /restoreRemovedPhoto/);
  assert.match(admin, /report-restore/);

  const reportedLib = readFileSync(path.join(here, "reportedPhotos.ts"), "utf8");
  assert.match(reportedLib, /purgedKeys/);
  assert.match(reportedLib, /originalKey: photosTable\.originalKey/);
  assert.match(reportedLib, /recordPhotoReport/);
  assert.match(reportedLib, /syncPhotoReportCount/);
  assert.match(reportedLib, /HAVING COUNT\(r\.id\) >= 1/);
  assert.match(reportedLib, /status IN \('removed', 'owner_removed'\)/);

  const page = readFileSync(path.join(here, "../routes/moderationPage.ts"), "utf8");
  assert.match(page, /Reported photos/);
  assert.match(page, /Removed photos/);
  assert.match(page, /\/api\/admin\/reported-photos/);
  assert.match(page, /\/api\/admin\/removed-photos/);
  assert.match(page, /data-keep/);
  assert.match(page, /data-remove/);
  assert.match(page, /data-restore/);
  assert.match(page, /Auto-hidden/);
  assert.match(page, /renderReported/);
  assert.match(page, /renderRemoved/);

  const auth = readFileSync(path.join(here, "moderationAuth.ts"), "utf8");
  assert.match(auth, /report-keep/);
  assert.match(auth, /report-remove/);
});

test("Keep clears reports; Remove sets status removed (Neon test branch)", async (t) => {
  if (!databaseUrl) {
    t.skip("DATABASE_URL unset — set to Neon br-ancient-pine-aqwxwgt2");
    return;
  }
  if (refuseProdUrl(databaseUrl)) {
    t.skip("Refusing DATABASE_URL that looks like production");
    return;
  }

  const { eq } = await import("drizzle-orm");
  const { db, photosTable, reportsTable, usersTable } = await import("@workspace/db");
  const {
    keepReportedPhoto,
    listReportedPhotos,
    removeReportedPhoto,
  } = await import("./reportedPhotos");

  const tag = randomUUID().replace(/-/g, "").slice(0, 12);
  const [owner] = await db
    .insert(usersTable)
    .values({
      authId: `user_test_report_owner_${tag}`,
      deviceId: null,
      countryCode: "GB",
    })
    .returning({ id: usersTable.id });
  const reporters = [];
  for (let i = 0; i < 3; i += 1) {
    const [u] = await db
      .insert(usersTable)
      .values({
        authId: `user_test_report_r${i}_${tag}`,
        deviceId: null,
        countryCode: "GB",
      })
      .returning({ id: usersTable.id });
    reporters.push(u);
  }
  assert.ok(owner?.id);

  const [photo] = await db
    .insert(photosTable)
    .values({
      userId: owner.id,
      bytesBase64: null,
      mimeType: "image/jpeg",
      theme: "report-test",
      countryCode: "GB",
      captureCountryCode: "GB",
      reportCount: 3,
      status: "active",
    })
    .returning({ id: photosTable.id });
  assert.ok(photo?.id);

  for (let i = 0; i < reporters.length; i += 1) {
    await db.insert(reportsTable).values({
      reporterUserId: reporters[i]!.id,
      photoId: photo.id,
      reason: i === 0 ? "spam" : i === 1 ? "off-topic" : null,
    });
  }

  const listed = await listReportedPhotos(80);
  const hit = listed.find((row) => row.photoId === photo.id);
  assert.ok(hit, "reported photo should appear in list");
  assert.equal(hit.reportCount, 3);
  assert.equal(hit.autoHidden, true);
  assert.ok(hit.reasons.includes("spam"));
  assert.ok(hit.reasons.includes("off-topic"));
  assert.ok(hit.firstReportedAt);
  assert.ok(hit.lastReportedAt);

  const kept = await keepReportedPhoto(photo.id);
  assert.equal(kept.ok, true);
  const afterKeep = await db
    .select({ reportCount: photosTable.reportCount, status: photosTable.status })
    .from(photosTable)
    .where(eq(photosTable.id, photo.id))
    .limit(1);
  assert.equal(afterKeep[0]?.reportCount, 0);
  assert.equal(afterKeep[0]?.status, "active");
  const leftoverReports = await db
    .select({ id: reportsTable.id })
    .from(reportsTable)
    .where(eq(reportsTable.photoId, photo.id));
  assert.equal(leftoverReports.length, 0);
  assert.equal(
    (await listReportedPhotos(80)).some((row) => row.photoId === photo.id),
    false,
  );

  // Re-report once so Remove has a row to act on, then take down.
  await db.insert(reportsTable).values({
    reporterUserId: reporters[0]!.id,
    photoId: photo.id,
    reason: "again",
  });
  await db
    .update(photosTable)
    .set({ reportCount: 1 })
    .where(eq(photosTable.id, photo.id));

  const removed = await removeReportedPhoto(photo.id);
  assert.equal(removed.ok, true);
  const afterRemove = await db
    .select({ status: photosTable.status })
    .from(photosTable)
    .where(eq(photosTable.id, photo.id))
    .limit(1);
  assert.equal(afterRemove[0]?.status, "removed");
  assert.equal(
    (await listReportedPhotos(80)).some((row) => row.photoId === photo.id),
    false,
  );
  const { listRemovedPhotos, restoreRemovedPhoto } = await import("./reportedPhotos");
  const removedHit = (await listRemovedPhotos(80)).find((row) => row.photoId === photo.id);
  assert.ok(removedHit, "removed photo should appear in Removed list");
  assert.equal(removedHit.status, "removed");
  const restored = await restoreRemovedPhoto(photo.id);
  assert.equal(restored.ok, true);

  // Cleanup test rows (cascade reports via photo delete).
  await db.delete(photosTable).where(eq(photosTable.id, photo.id));
  await db.delete(usersTable).where(eq(usersTable.id, owner.id));
  for (const r of reporters) {
    await db.delete(usersTable).where(eq(usersTable.id, r!.id));
  }
});
