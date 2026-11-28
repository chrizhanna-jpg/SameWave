import { and, inArray, isNotNull, lte, notInArray } from "drizzle-orm";
import { db, echoesTable, photosTable } from "@workspace/db";
import { logger } from "./logger";
import { deletePhotoObjects } from "./r2PhotoStore";

export { expiredIdsNotInEchoes } from "./echoPhotoRetention";

/**
 * Hard-delete photos whose `expires_at` has passed — but never photos that
 * sit in a ripple or wave (any echo row). Chris (28 Nov): 7-day cleanup
 * applies only to photos in neither a ripple nor a wave. Echoes, votes,
 * reports, and seen-photo rows cascade via FK for rows we do delete.
 * Pro rows keep `expires_at = null` and are never selected here.
 */
export async function purgeExpiredPhotos(): Promise<number> {
  const attached = await db
    .select({
      low: echoesTable.photoLowId,
      high: echoesTable.photoHighId,
    })
    .from(echoesTable);
  const attachedIds = [
    ...new Set(attached.flatMap((row) => [row.low, row.high])),
  ];

  const whereExpired = and(
    isNotNull(photosTable.expiresAt),
    lte(photosTable.expiresAt, new Date()),
  );

  const doomed = await db
    .select({
      id: photosTable.id,
      originalKey: photosTable.originalKey,
      displayKey: photosTable.displayKey,
      deckPreviewKey: photosTable.deckPreviewKey,
      audioKey: photosTable.audioKey,
    })
    .from(photosTable)
    .where(
      attachedIds.length > 0
        ? and(whereExpired, notInArray(photosTable.id, attachedIds))
        : whereExpired,
    );
  if (doomed.length === 0) return 0;

  const deleted = await db
    .delete(photosTable)
    .where(
      inArray(
        photosTable.id,
        doomed.map((row) => row.id),
      ),
    )
    .returning({ id: photosTable.id });

  const deletedIds = new Set(deleted.map((row) => row.id));
  const removed = doomed.filter((row) => deletedIds.has(row.id));
  if (removed.length > 0) {
    await deletePhotoObjects(
      removed.flatMap((row) => [
        row.originalKey,
        row.displayKey,
        row.deckPreviewKey,
        row.audioKey,
      ]),
    ).catch((err) => {
      logger.warn({ err, count: removed.length }, "expired photo object delete failed");
    });
    logger.info(
      { count: removed.length, skippedInEcho: attachedIds.length },
      "purged expired photos (echo-attached skipped)",
    );
  }

  return removed.length;
}
