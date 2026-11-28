/**
 * Wipe a SameWave account: DB row (cascades photos, echoes, push tokens,
 * votes, reports, seen, photo_send_log) + R2 objects + Clerk user.
 * No new tables or columns.
 */
import { createClerkClient } from "@clerk/express";
import { db, photosTable, usersTable } from "@workspace/db";
import { eq } from "drizzle-orm";

import { deletePhotoObjects } from "./r2PhotoStore";

export type DeleteAccountInput = {
  userId: string;
  authId: string;
  /** Injected in tests; default uses Clerk Backend SDK. */
  deleteClerkUser?: (authId: string) => Promise<void>;
};

export type DeleteAccountResult = {
  photoCount: number;
  clerkDeleted: boolean;
};

async function defaultDeleteClerkUser(authId: string): Promise<void> {
  const secretKey = process.env.CLERK_SECRET_KEY?.trim();
  if (!secretKey) {
    throw new Error("CLERK_SECRET_KEY unset — cannot delete Clerk user");
  }
  const clerk = createClerkClient({ secretKey });
  await clerk.users.deleteUser(authId);
}

export async function deleteUserAccount(
  input: DeleteAccountInput,
): Promise<DeleteAccountResult> {
  const photos = await db
    .select({
      id: photosTable.id,
      originalKey: photosTable.originalKey,
      displayKey: photosTable.displayKey,
      deckPreviewKey: photosTable.deckPreviewKey,
      audioKey: photosTable.audioKey,
    })
    .from(photosTable)
    .where(eq(photosTable.userId, input.userId));

  // DB first so a Clerk failure cannot leave an orphaned live account with data.
  // Cascading FKs remove photos, echoes, push tokens, votes, reports, seen rows,
  // and photo_send_log (ensureDeckPreviewSchema: ON DELETE CASCADE).
  await db.delete(usersTable).where(eq(usersTable.id, input.userId));

  const keys = photos.flatMap(
    (p: {
      originalKey: string | null;
      displayKey: string | null;
      deckPreviewKey: string | null;
      audioKey: string | null;
    }) => [p.originalKey, p.displayKey, p.deckPreviewKey, p.audioKey],
  );
  await deletePhotoObjects(keys).catch(() => undefined);

  const deleteClerk = input.deleteClerkUser ?? defaultDeleteClerkUser;
  await deleteClerk(input.authId);

  return { photoCount: photos.length, clerkDeleted: true };
}
