import type { Logger } from "pino";
import { deletePhotoObjects } from "./r2PhotoStore";

export type PhotoObjectKeys = {
  originalKey?: string | null;
  displayKey?: string | null;
  deckPreviewKey?: string | null;
  audioKey?: string | null;
};

/**
 * Best-effort R2 delete so public object URLs stop working after take-down.
 * Never blocks the caller; logs failures only.
 */
export async function bestEffortPurgePhotoObjects(
  keys: PhotoObjectKeys,
  log?: Pick<Logger, "warn">,
  context?: Record<string, unknown>,
): Promise<void> {
  try {
    await deletePhotoObjects([
      keys.originalKey,
      keys.displayKey,
      keys.deckPreviewKey,
      keys.audioKey,
    ]);
  } catch (err) {
    log?.warn?.({ err, ...context }, "R2 photo object purge failed");
  }
}
