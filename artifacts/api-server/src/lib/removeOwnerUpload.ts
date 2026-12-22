/**
 * Owner soft-delete: stop matching, hide from Past moments, clear pending offers.
 * Mutual Waves keep the photo row so existing pairs still load.
 */
import { and, eq, ne, or } from "drizzle-orm";
import { db, echoesTable, photosTable, votesTable } from "@workspace/db";

import { invalidateCachedDisplayBytes } from "./photoImageResize";
import {
  noticeRecipientsForPendingEchoes,
  protectedInboundVotersForMutualWaves,
} from "./removeOwnerUploadHelpers";
import { queueRippleRemovedNotices } from "./rippleRemovedNotices";
import { revokeEchoForUnvote } from "../routes/echoes";
import type { PhotoObjectKeys } from "./bestEffortPurgePhotoObjects";

export const OWNER_REMOVED_PHOTO_STATUS = "owner_removed";

export async function removeOwnerUpload(
  userId: string,
  photoId: string,
): Promise<
  | { ok: true; purgedKeys: PhotoObjectKeys | null }
  | { ok: false; status: 404 | 403 }
> {
  let purgeKeys: PhotoObjectKeys | null = null;
  const result = await db.transaction(async (tx) => {
    const rows = await tx
      .select({
        id: photosTable.id,
        userId: photosTable.userId,
        status: photosTable.status,
        originalKey: photosTable.originalKey,
        displayKey: photosTable.displayKey,
        deckPreviewKey: photosTable.deckPreviewKey,
        audioKey: photosTable.audioKey,
      })
      .from(photosTable)
      .where(eq(photosTable.id, photoId))
      .limit(1)
      .for("update");
    const row = rows[0];
    if (!row) return { kind: "missing" as const };
    if (row.userId !== userId) return { kind: "forbidden" as const };
    if (row.status === OWNER_REMOVED_PHOTO_STATUS) {
      return { kind: "done" as const, noticeUserIds: [] as string[], purge: false as const };
    }
    if (row.status !== "active") return { kind: "missing" as const };

    const noticeUserIds = new Set<string>();

    const mutualEchoes = await tx
      .select({
        photoLowId: echoesTable.photoLowId,
        photoHighId: echoesTable.photoHighId,
        userLowId: echoesTable.userLowId,
        userHighId: echoesTable.userHighId,
      })
      .from(echoesTable)
      .where(
        and(
          eq(echoesTable.state, "mutual"),
          or(
            eq(echoesTable.photoLowId, photoId),
            eq(echoesTable.photoHighId, photoId),
          ),
        ),
      );
    const protectedInbound = protectedInboundVotersForMutualWaves(
      mutualEchoes,
      photoId,
    );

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

    const pendingEchoes = await tx
      .select({
        userLowId: echoesTable.userLowId,
        userHighId: echoesTable.userHighId,
      })
      .from(echoesTable)
      .where(
        and(
          eq(echoesTable.state, "pending"),
          or(
            eq(echoesTable.photoLowId, photoId),
            eq(echoesTable.photoHighId, photoId),
          ),
        ),
      );
    for (const id of noticeRecipientsForPendingEchoes(pendingEchoes, userId)) {
      noticeUserIds.add(id);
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

    const inboundVotes = await tx
      .select({ voterUserId: votesTable.voterUserId })
      .from(votesTable)
      .where(
        and(
          eq(votesTable.photoId, photoId),
          eq(votesTable.verdict, "same"),
          ne(votesTable.voterUserId, userId),
        ),
      );
    for (const vote of inboundVotes) {
      if (protectedInbound.has(vote.voterUserId)) continue;
      noticeUserIds.add(vote.voterUserId);
      await revokeEchoForUnvote(tx, {
        unvoterUserId: vote.voterUserId,
        unvotedPhotoId: photoId,
      });
      await tx
        .delete(votesTable)
        .where(
          and(
            eq(votesTable.voterUserId, vote.voterUserId),
            eq(votesTable.photoId, photoId),
          ),
        );
    }

    await tx
      .update(photosTable)
      .set({ status: OWNER_REMOVED_PHOTO_STATUS })
      .where(eq(photosTable.id, photoId));
    return {
      kind: "done" as const,
      noticeUserIds: [...noticeUserIds],
      purge: true as const,
      keys: {
        originalKey: row.originalKey,
        displayKey: row.displayKey,
        deckPreviewKey: row.deckPreviewKey,
        audioKey: row.audioKey,
      },
    };
  });

  if (result.kind === "missing") return { ok: false, status: 404 };
  if (result.kind === "forbidden") return { ok: false, status: 403 };
  if ("noticeUserIds" in result && result.noticeUserIds.length > 0) {
    await queueRippleRemovedNotices(result.noticeUserIds);
  }
  if ("purge" in result && result.purge && "keys" in result) {
    purgeKeys = result.keys;
  }
  invalidateCachedDisplayBytes(photoId);
  return { ok: true, purgedKeys: purgeKeys };
}