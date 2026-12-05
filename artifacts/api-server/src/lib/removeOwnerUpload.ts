/**
 * Owner soft-delete: stop matching, hide from Past moments, clear pending offers.
 * Mutual Waves keep the photo row so existing pairs still load.
 */
import { and, eq, or } from "drizzle-orm";
import { db, echoesTable, photosTable, votesTable } from "@workspace/db";

import { invalidateCachedDisplayBytes } from "./photoImageResize";
import { revokeEchoForUnvote } from "../routes/echoes";

export const OWNER_REMOVED_PHOTO_STATUS = "owner_removed";

export async function removeOwnerUpload(
  userId: string,
  photoId: string,
): Promise<{ ok: true } | { ok: false; status: 404 | 403 }> {
  const result = await db.transaction(async (tx) => {
    const rows = await tx
      .select({
        id: photosTable.id,
        userId: photosTable.userId,
        status: photosTable.status,
      })
      .from(photosTable)
      .where(eq(photosTable.id, photoId))
      .limit(1)
      .for("update");
    const row = rows[0];
    if (!row) return { kind: "missing" as const };
    if (row.userId !== userId) return { kind: "forbidden" as const };
    if (row.status === OWNER_REMOVED_PHOTO_STATUS) {
      return { kind: "done" as const };
    }
    if (row.status !== "active") return { kind: "missing" as const };

    const votesUsingPhoto = await tx
      .select({ photoId: votesTable.photoId })
      .from(votesTable)
      .where(
        and(
          eq(votesTable.voterUserId, userId),
          eq(votesTable.voterPhotoId, photoId),
          eq(votesTable.verdict, "same"),
        ),
      );
    for (const vote of votesUsingPhoto) {
      await revokeEchoForUnvote(tx, {
        unvoterUserId: userId,
        unvotedPhotoId: vote.photoId,
      });
      await tx
        .delete(votesTable)
        .where(
          and(
            eq(votesTable.voterUserId, userId),
            eq(votesTable.photoId, vote.photoId),
          ),
        );
    }

    await tx
      .delete(echoesTable)
      .where(
        and(
          eq(echoesTable.state, "pending"),
          or(
            eq(echoesTable.photoLowId, photoId),
            eq(echoesTable.photoHighId, photoId),
          ),
        ),
      );

    await tx
      .update(photosTable)
      .set({ status: OWNER_REMOVED_PHOTO_STATUS })
      .where(eq(photosTable.id, photoId));
    return { kind: "done" as const };
  });

  if (result.kind === "missing") return { ok: false, status: 404 };
  if (result.kind === "forbidden") return { ok: false, status: 403 };
  invalidateCachedDisplayBytes(photoId);
  return { ok: true };
}