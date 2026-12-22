import { Router, type IRouter } from "express";
import { and, desc, eq, or, sql } from "drizzle-orm";
import { db, echoesTable, photosTable, votesTable } from "@workspace/db";
import { resolveUserFromRequest } from "../lib/users";
import { sendPushToUser } from "../lib/push";
import { PUSH_COPY } from "../lib/pushCopy";
import { logger } from "../lib/logger";
import {
  isoOrNull,
  pairPhotoIdsForUser,
  pairPhotoOwners,
  startedByMeFromVoteRows,
  viewerOwnsLowPhoto,
} from "../lib/echoViewer";
import {
  loadEchoAudioFields,
  preferredImageKey,
  resolveServedImageUri,
} from "../lib/r2PhotoStore";
import { REPORT_HIDE_THRESHOLD } from "../lib/reportedPhotos";
import { echoWriteRateLimiter } from "../middlewares/rateLimit";

export { startedByMeFromVoteRows } from "../lib/echoViewer";

const router: IRouter = Router();

// Helper: build the canonical (low, high) photo-pair ordering used by
// the unique index on `echoes`. Lexicographic on the varchar UUIDs.
function orderPair<A>(
  aId: string,
  bId: string,
  aPayload: A,
  bPayload: A,
): { lowId: string; highId: string; lowPayload: A; highPayload: A } {
  if (aId < bId) {
    return { lowId: aId, highId: bId, lowPayload: aPayload, highPayload: bPayload };
  }
  return { lowId: bId, highId: aId, lowPayload: aPayload, highPayload: bPayload };
}

/**
 * Idempotent: when user X taps "same same" on user Y's photo while
 * representing one of X's own photos, we upsert a row for the unordered
 * pair. If the row already exists with `pendingFromUserId = Y` (i.e. Y
 * already tapped on X's photo earlier), this flips the row to `mutual`.
 *
 * Returns:
 *   { state: "pending" | "mutual" | "skipped" }
 *
 * "skipped" when self-vote, or either photo is missing/expired/etc — the
 * vote itself still succeeds (handled in the vote endpoint), we just
 * don't materialise an echo offer.
 */
export async function recordEchoOffer(input: {
  voterUserId: string;
  voterPhotoId: string;
  targetPhotoId: string;
}): Promise<{ state: "pending" | "mutual" | "skipped"; id?: string }> {
  const { voterUserId, voterPhotoId, targetPhotoId } = input;
  if (!voterPhotoId || !targetPhotoId || voterPhotoId === targetPhotoId) {
    return { state: "skipped" };
  }

  // Look up both photos in one round-trip. Need owner ID + theme. Skip if
  // either is missing, removed, expired, or owned by the same user.
  const rows = await db
    .select({
      id: photosTable.id,
      userId: photosTable.userId,
      theme: photosTable.theme,
      status: photosTable.status,
      expiresAt: photosTable.expiresAt,
    })
    .from(photosTable)
    .where(or(eq(photosTable.id, voterPhotoId), eq(photosTable.id, targetPhotoId)));

  const voterPhoto = rows.find((r) => r.id === voterPhotoId);
  const targetPhoto = rows.find((r) => r.id === targetPhotoId);
  if (!voterPhoto || !targetPhoto) return { state: "skipped" };
  if (voterPhoto.status !== "active" || targetPhoto.status !== "active") {
    return { state: "skipped" };
  }
  const now = Date.now();
  if (
    (voterPhoto.expiresAt && voterPhoto.expiresAt.getTime() <= now) ||
    (targetPhoto.expiresAt && targetPhoto.expiresAt.getTime() <= now)
  ) {
    return { state: "skipped" };
  }
  if (voterPhoto.userId !== voterUserId) return { state: "skipped" };
  if (voterPhoto.userId === targetPhoto.userId) return { state: "skipped" };

  const pair = orderPair(
    voterPhotoId,
    targetPhotoId,
    { userId: voterPhoto.userId, theme: voterPhoto.theme },
    { userId: targetPhoto.userId, theme: targetPhoto.theme },
  );
  const echoTheme =
    voterPhoto.theme?.trim() ||
    targetPhoto.theme?.trim() ||
    pair.lowPayload.theme ||
    pair.highPayload.theme ||
    "";

  // Read the row's current state BEFORE we upsert so we can detect a
  // genuine state transition (no row → pending, or pending → mutual)
  // and only fire a push on those edges. Without this, repeating the
  // same vote (clients retry, idempotent re-tap, etc.) would keep
  // re-sending the same notification and spam the recipient.
  const existingRows = await db
    .select({
      state: echoesTable.state,
      pendingFromUserId: echoesTable.pendingFromUserId,
    })
    .from(echoesTable)
    .where(
      and(
        eq(echoesTable.photoLowId, pair.lowId),
        eq(echoesTable.photoHighId, pair.highId),
      ),
    )
    .limit(1);
  const before = existingRows[0];

  // Atomic upsert. The conflict path checks whether the existing row's
  // `pending_from_user_id` is the OTHER user — if so, the new tap
  // completes the loop and we promote to mutual. Otherwise the row stays
  // pending (re-voting from the same direction is a no-op).
  const upserted = await db
    .insert(echoesTable)
    .values({
      photoLowId: pair.lowId,
      photoHighId: pair.highId,
      userLowId: pair.lowPayload.userId,
      userHighId: pair.highPayload.userId,
      theme: echoTheme,
      state: "pending",
      pendingFromUserId: voterUserId,
    })
    .onConflictDoUpdate({
      target: [echoesTable.photoLowId, echoesTable.photoHighId],
      set: {
        state: sql`CASE
          WHEN ${echoesTable.state} = 'pending'
            AND ${echoesTable.pendingFromUserId} IS NOT NULL
            AND ${echoesTable.pendingFromUserId} <> ${voterUserId}
          THEN 'mutual'
          ELSE ${echoesTable.state}
        END`,
        pendingFromUserId: sql`CASE
          WHEN ${echoesTable.state} = 'pending'
            AND ${echoesTable.pendingFromUserId} IS NOT NULL
            AND ${echoesTable.pendingFromUserId} <> ${voterUserId}
          THEN NULL
          ELSE ${echoesTable.pendingFromUserId}
        END`,
        mutualAt: sql`CASE
          WHEN ${echoesTable.state} = 'pending'
            AND ${echoesTable.pendingFromUserId} IS NOT NULL
            AND ${echoesTable.pendingFromUserId} <> ${voterUserId}
          THEN now()
          ELSE ${echoesTable.mutualAt}
        END`,
      },
    })
    .returning({
      id: echoesTable.id,
      state: echoesTable.state,
    });

  const row = upserted[0];
  if (!row) return { state: "skipped" };

  // Push on genuine edges only (idempotent re-votes must not re-notify).
  const becameMutual =
    !!before && before.state === "pending" && row.state === "mutual";
  // Fresh pending: no row before, or we just created pending (not mutual).
  const becamePending = !before && row.state === "pending";
  const recipientUserId =
    pair.lowPayload.userId === voterUserId
      ? pair.highPayload.userId
      : pair.lowPayload.userId;
  const echoId = row.id;
  if (becamePending) {
    // Chris (28 Nov): ripple-arrival push to User 2. Android only (no APNs yet).
    // Opens Make a wave / Waves tab — not the mutual splash.
    const pendingData = {
      deepLink: "/(tabs)/waves",
      echoId,
      state: "pending" as const,
      reveal: "0",
      a: pair.lowId,
      b: pair.highId,
    };
    void sendPushToUser(
      recipientUserId,
      {
        title: PUSH_COPY.pending.title,
        body: PUSH_COPY.pending.body,
        categoryId: PUSH_COPY.pending.categoryId,
        data: pendingData,
      },
      { platforms: ["android"] },
    ).catch((err) => logger.error({ err }, "echo push (pending) failed"));
  }
  if (becameMutual) {
    // Chris (28 Nov): wave-match push to BOTH phones.
    // Client routes waveId → full-screen Wave reveal (`/wave/[id]?reveal=1`).
    const waveLink = `/wave/${encodeURIComponent(echoId)}?reveal=1`;
    const pairLink = `/echo-pair?a=${encodeURIComponent(
      pair.lowId,
    )}&b=${encodeURIComponent(pair.highId)}`;
    const mutualData = {
      deepLink: waveLink,
      legacyDeepLink: pairLink,
      waveId: echoId,
      echoId,
      state: "mutual" as const,
      reveal: "1",
      a: pair.lowId,
      b: pair.highId,
    };
    void Promise.allSettled([
      sendPushToUser(recipientUserId, {
        title: PUSH_COPY.mutual.title,
        body: PUSH_COPY.mutual.body,
        categoryId: PUSH_COPY.mutual.categoryId,
        data: mutualData,
      }),
      sendPushToUser(voterUserId, {
        title: PUSH_COPY.mutual.title,
        body: PUSH_COPY.mutual.body,
        categoryId: PUSH_COPY.mutual.categoryId,
        data: mutualData,
      }),
    ]).catch((err) => logger.error({ err }, "echo push (mutual) failed"));
  }

  return { state: row.state === "mutual" ? "mutual" : "pending", id: row.id };
}

/**
 * Cascade-clean any echo affected by a user undoing their "same" vote
 * on a particular photo. Called from inside the unvote transaction
 * (see POST /photos/:id/unvote) so the vote delete and the cascade
 * commit atomically — either both happen or neither does.
 *
 * Background: a wave (mutual echo) exists only because BOTH sides have
 * a "same" vote on the other's photo. If either side withdraws their
 * vote, the wave should dissolve — the user's stated design rule is
 * "you can't undo a wave directly, but undoing either underlying
 * ripple cancels it". A pending offer follows the same logic: if the
 * sole same-vote that created it is gone, the offer is gone too.
 *
 * Logic per affected echo (one user has just unvoted on `unvotedPhotoId`):
 *   - If the OTHER side still has a "same" vote on the unvoter's photo
 *     in this pair → revert to pending, with the other side as the
 *     pending offerer (the other side's standing offer is still real).
 *   - Otherwise → delete the echo. With both votes gone there is no
 *     longer any pair to track.
 *
 * Concurrency: the candidate echoes are SELECTed FOR UPDATE so two
 * concurrent unvotes on either side of the same pair serialize at the
 * row level — the second one observes the first one's write and
 * recomputes correctly.
 *
 * Errors propagate to the caller (the route handler) so the enclosing
 * transaction can roll the vote delete back too. We never want to
 * leave a vote deleted while its echo lingers.
 */
export async function revokeEchoForUnvote(
  tx: Pick<typeof db, "select" | "update" | "delete">,
  input: {
    unvoterUserId: string;
    unvotedPhotoId: string;
  },
): Promise<{ updated: number; deleted: number }> {
  const { unvoterUserId, unvotedPhotoId } = input;
  // Find every echo where the unvoter is a participant and the
  // OTHER photo in the pair is the one they just unvoted on. There
  // can be multiple if the unvoter has several photos that each
  // produced an echo with the same target. Lock the rows for the
  // duration of the transaction so concurrent cascades serialize.
  const candidates = await tx
    .select({
      id: echoesTable.id,
      photoLowId: echoesTable.photoLowId,
      photoHighId: echoesTable.photoHighId,
      userLowId: echoesTable.userLowId,
      userHighId: echoesTable.userHighId,
      state: echoesTable.state,
    })
    .from(echoesTable)
    .where(
      and(
        or(
          eq(echoesTable.userLowId, unvoterUserId),
          eq(echoesTable.userHighId, unvoterUserId),
        ),
        or(
          eq(echoesTable.photoLowId, unvotedPhotoId),
          eq(echoesTable.photoHighId, unvotedPhotoId),
        ),
      ),
    )
    .for("update");

  let updated = 0;
  let deleted = 0;
  for (const echo of candidates) {
    const ownerRows = await tx
      .select({ id: photosTable.id, userId: photosTable.userId })
      .from(photosTable)
      .where(
        or(
          eq(photosTable.id, echo.photoLowId),
          eq(photosTable.id, echo.photoHighId),
        ),
      );
    const lowPhotoUserId =
      ownerRows.find((p) => p.id === echo.photoLowId)?.userId ?? null;
    const highPhotoUserId =
      ownerRows.find((p) => p.id === echo.photoHighId)?.userId ?? null;
    const sides = pairPhotoIdsForUser(
      {
        photoLowId: echo.photoLowId,
        photoHighId: echo.photoHighId,
        userLowId: echo.userLowId,
        userHighId: echo.userHighId,
        lowPhotoUserId,
        highPhotoUserId,
      },
      unvoterUserId,
    );
    // Unvote applies to the other person's photo in this pair.
    if (unvotedPhotoId !== sides.theirPhotoId) continue;
    const myPhotoId = sides.myPhotoId;
    const otherUserId = sides.otherUserId;

    // Does the other side still have a standing "same" vote on MY
    // photo in this pair? If so, the echo should revert to a pending
    // offer from them. If not, the pair has nothing left holding it
    // together.
    const otherVote = await tx
      .select({ id: votesTable.id })
      .from(votesTable)
      .where(
        and(
          eq(votesTable.voterUserId, otherUserId),
          eq(votesTable.photoId, myPhotoId),
          eq(votesTable.verdict, "same"),
        ),
      )
      .limit(1);

    if (otherVote.length > 0) {
      await tx
        .update(echoesTable)
        .set({
          state: "pending",
          pendingFromUserId: otherUserId,
          mutualAt: null,
        })
        .where(eq(echoesTable.id, echo.id));
      updated++;
    } else {
      await tx.delete(echoesTable).where(eq(echoesTable.id, echo.id));
      deleted++;
    }
  }
  return { updated, deleted };
}

// Shape returned by inbox / mutual list endpoints. The "mine" / "theirs"
// framing is computed against the requesting user so the mobile UI doesn't
// have to disambiguate low/high columns.
type EchoCard = {
  id: string;
  state: "pending" | "mutual";
  theme: string;
  createdAt: string | Date;
  mutualAt: string | Date | null;
  /** True when this user sent the first Ripple on the pair. */
  youSentFirst?: boolean;
  /**
   * Mutual Waves only: true when this user sent the first Ripple, false when
   * the other person did. Null only when neither pair vote nor first-ripple
   * voter can be resolved.
   */
  startedByMe?: boolean | null;
  mine: {
    id: string;
    uri: string;
    countryCode: string | null;
    captureCountryCode: string | null;
    captureCountrySource: string | null;
    capturedAt: string | null;
    createdAt: string | null;
    theme: string;
    emotion: string | null;
  };
  theirs: {
    id: string;
    uri: string;
    countryCode: string | null;
    captureCountryCode: string | null;
    captureCountrySource: string | null;
    capturedAt: string | null;
    createdAt: string | null;
    theme: string;
    emotion: string | null;
  };
};

/**
 * Echo JSON still exposes `uri`. R2 rows return the public object URL (the
 * shipped app passes that straight to Image). Postgres rows stay data URIs.
 * CASE skips the byte columns when a key is set so those rows are not detoasted.
 */
function displayOrOriginalSql(
  alias: "pl" | "ph",
  bytesAlias: "lowBytes" | "highBytes",
  mimeAlias: "lowMime" | "highMime",
) {
  const table = sql.raw(alias);
  return sql`
    CASE
      WHEN NULLIF(btrim(${table}.display_key), '') IS NOT NULL THEN NULL
      WHEN NULLIF(btrim(${table}.original_key), '') IS NOT NULL THEN NULL
      WHEN ${table}.display_bytes_base64 IS NOT NULL
       AND ${table}.display_bytes_base64 <> ''
      THEN ${table}.display_bytes_base64
      ELSE ${table}.bytes_base64
    END AS ${sql.raw(`"${bytesAlias}"`)},
    CASE
      WHEN ${table}.display_bytes_base64 IS NOT NULL
       AND ${table}.display_bytes_base64 <> ''
      THEN COALESCE(NULLIF(${table}.display_mime, ''), ${table}.mime_type)
      ELSE ${table}.mime_type
    END AS ${sql.raw(`"${mimeAlias}"`)}`;
}

function photoObjectKeySql(alias: "pl" | "ph", prefix: "low" | "high") {
  const table = sql.raw(alias);
  return sql`
    ${table}.display_key AS ${sql.raw(`"${prefix}DisplayKey"`)},
    ${table}.original_key AS ${sql.raw(`"${prefix}OriginalKey"`)},
    ${table}.audio_key AS ${sql.raw(`"${prefix}AudioKey"`)}`;
}

/** Pair-scoped same-votes, using photo owners rather than denormalised user slots. */
function pairVoteSql(userId: string) {
  return sql`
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
        ) AS "theirSameVoteAt"`;
}

function photoSideFromRow(
  row: Record<string, unknown>,
  side: "low" | "high",
): {
  id: string;
  uri: string;
  countryCode: string | null;
  captureCountryCode: string | null;
  captureCountrySource: string | null;
  capturedAt: string | null;
  createdAt: string | null;
  theme: string;
  emotion: string | null;
} {
  const captureRaw = row[`${side}CaptureCountry`] as string | null;
  const declaredRaw = row[`${side}Country`] as string | null;
  const sourceRaw = row[`${side}CaptureCountrySource`] as string | null;
  const emotionRaw = row[`${side}Emotion`] as string | null;
  const capture =
    typeof captureRaw === "string" && captureRaw.trim().length === 2
      ? captureRaw.trim().toUpperCase()
      : null;
  const declared =
    typeof declaredRaw === "string" && declaredRaw.trim().length === 2
      ? declaredRaw.trim().toUpperCase()
      : null;
  const source =
    typeof sourceRaw === "string" &&
    ["gps", "photo", "fallback"].includes(sourceRaw.trim().toLowerCase())
      ? sourceRaw.trim().toLowerCase()
      : null;
  const emotion =
    typeof emotionRaw === "string" && emotionRaw.trim().length > 0
      ? emotionRaw.trim().toLowerCase()
      : null;
  const bytes = row[`${side}Bytes`];
  return {
    id: String(row[`photo${side === "low" ? "Low" : "High"}Id`]),
    uri: resolveServedImageUri({
      objectKey: preferredImageKey(
        row[`${side}DisplayKey`] as string | null,
        row[`${side}OriginalKey`] as string | null,
      ),
      bytesBase64: typeof bytes === "string" ? bytes : null,
      mimeType: typeof row[`${side}Mime`] === "string" ? String(row[`${side}Mime`]) : null,
    }),
    countryCode: capture ?? declared,
    captureCountryCode: capture,
    captureCountrySource: source,
    // Real capture instant of this side's photo; null falls back to its
    // upload/share time (createdAt) for the temporal tier on the client.
    capturedAt: isoOrNull(row[`${side}CapturedAt`]),
    createdAt: isoOrNull(row[`${side}CreatedAt`]),
    theme: String(row[`${side}Theme`] ?? ""),
    emotion,
  };
}

function buildEchoCard(
  row: Record<string, unknown>,
  meId: string,
): EchoCard {
  const lowSide = photoSideFromRow(row, "low");
  const highSide = photoSideFromRow(row, "high");
  const mineIsLow = viewerOwnsLowPhoto(row, meId);
  const mine = mineIsLow ? lowSide : highSide;
  const theirs = mineIsLow ? highSide : lowSide;
  const stateRaw = String(row.state);
  const firstRippleUserId =
    typeof row.firstRippleUserId === "string" ? row.firstRippleUserId : null;
  const mutual = stateRaw === "mutual";
  return {
    id: String(row.id),
    state: mutual ? "mutual" : "pending",
    theme: String(row.theme ?? ""),
    createdAt: row.createdAt as string | Date,
    mutualAt: (row.mutualAt as string | Date | null) ?? null,
    youSentFirst: firstRippleUserId ? firstRippleUserId === meId : undefined,
    startedByMe: mutual
      ? startedByMeFromVoteRows(row, meId, firstRippleUserId)
      : undefined,
    mine,
    theirs,
  };
}

// ---- GET /api/echoes/inbox ------------------------------------------------
// Pending offers waiting on ME to respond. I'm the side that has NOT yet
// tapped same-same — i.e. I own one of the photos in the pair, and the
// `pending_from_user_id` is the other user.
router.get("/echoes/inbox", async (req, res) => {
  try {
    const user = await resolveUserFromRequest(req);
    if (!user) {
      res.status(401).json({ error: "authentication required" });
      return;
    }
    const rows = await db.execute(sql`
      SELECT
        e.id,
        e.state,
        e.theme,
        e.created_at AS "createdAt",
        e.mutual_at AS "mutualAt",
        e.photo_low_id AS "photoLowId",
        e.photo_high_id AS "photoHighId",
        e.user_low_id AS "userLowId",
        e.user_high_id AS "userHighId",
        pl.user_id AS "lowPhotoUserId",
        ph.user_id AS "highPhotoUserId",
        ${displayOrOriginalSql("pl", "lowBytes", "lowMime")},
        pl.country_code AS "lowCountry",
        pl.capture_country_code AS "lowCaptureCountry",
        pl.capture_country_source AS "lowCaptureCountrySource",
        pl.captured_at AS "lowCapturedAt",
        pl.created_at AS "lowCreatedAt",
        pl.theme AS "lowTheme",
        pl.emotion AS "lowEmotion",
        ${photoObjectKeySql("pl", "low")},
        ${displayOrOriginalSql("ph", "highBytes", "highMime")},
        ${photoObjectKeySql("ph", "high")},
        ph.country_code AS "highCountry",
        ph.capture_country_code AS "highCaptureCountry",
        ph.capture_country_source AS "highCaptureCountrySource",
        ph.captured_at AS "highCapturedAt",
        ph.created_at AS "highCreatedAt",
        ph.theme AS "highTheme",
        ph.emotion AS "highEmotion"
      FROM echoes e
      JOIN photos pl ON pl.id = e.photo_low_id
      JOIN photos ph ON ph.id = e.photo_high_id
      WHERE e.state = 'pending'
        AND (e.user_low_id = ${user.id} OR e.user_high_id = ${user.id})
        AND e.pending_from_user_id IS NOT NULL
        AND e.pending_from_user_id <> ${user.id}
      ORDER BY e.created_at DESC
    `);
    const echoes = (rows.rows as Array<Record<string, unknown>>).map((r) =>
      buildEchoCard(r, user.id),
    );
    res.json({ echoes });
  } catch (err) {
    req.log.error({ err }, "echoes inbox failed");
    res.status(500).json({ error: "inbox failed" });
  }
});

// ---- GET /api/echoes/outbox -----------------------------------------------
// Pending Ripples this user sent — waiting on the other person to Wave back.
router.get("/echoes/outbox", async (req, res) => {
  try {
    const user = await resolveUserFromRequest(req);
    if (!user) {
      res.status(401).json({ error: "authentication required" });
      return;
    }
    const rows = await db.execute(sql`
      SELECT
        e.id,
        e.state,
        e.theme,
        e.created_at AS "createdAt",
        e.mutual_at AS "mutualAt",
        e.photo_low_id AS "photoLowId",
        e.photo_high_id AS "photoHighId",
        e.user_low_id AS "userLowId",
        e.user_high_id AS "userHighId",
        pl.user_id AS "lowPhotoUserId",
        ph.user_id AS "highPhotoUserId",
        ${displayOrOriginalSql("pl", "lowBytes", "lowMime")},
        pl.country_code AS "lowCountry",
        pl.capture_country_code AS "lowCaptureCountry",
        pl.capture_country_source AS "lowCaptureCountrySource",
        pl.captured_at AS "lowCapturedAt",
        pl.created_at AS "lowCreatedAt",
        pl.theme AS "lowTheme",
        pl.emotion AS "lowEmotion",
        ${photoObjectKeySql("pl", "low")},
        ${displayOrOriginalSql("ph", "highBytes", "highMime")},
        ${photoObjectKeySql("ph", "high")},
        ph.country_code AS "highCountry",
        ph.capture_country_code AS "highCaptureCountry",
        ph.capture_country_source AS "highCaptureCountrySource",
        ph.captured_at AS "highCapturedAt",
        ph.created_at AS "highCreatedAt",
        ph.theme AS "highTheme",
        ph.emotion AS "highEmotion"
      FROM echoes e
      JOIN photos pl ON pl.id = e.photo_low_id
      JOIN photos ph ON ph.id = e.photo_high_id
      WHERE e.state = 'pending'
        AND (e.user_low_id = ${user.id} OR e.user_high_id = ${user.id})
        AND e.pending_from_user_id = ${user.id}
      ORDER BY e.created_at DESC
    `);
    const echoes = (rows.rows as Array<Record<string, unknown>>).map((r) =>
      buildEchoCard(r, user.id),
    );
    res.json({ echoes });
  } catch (err) {
    req.log.error({ err }, "echoes outbox failed");
    res.status(500).json({ error: "outbox failed" });
  }
});

// ---- GET /api/echoes/mine -------------------------------------------------
// Mutual echoes I'm involved in (either side).
router.get("/echoes/mine", async (req, res) => {
  try {
    const user = await resolveUserFromRequest(req);
    if (!user) {
      res.status(401).json({ error: "authentication required" });
      return;
    }
    const rows = await db.execute(sql`
      SELECT
        e.id,
        e.state,
        e.theme,
        e.created_at AS "createdAt",
        -- Prefer true catch time; legacy mutual rows with null mutual_at fall
        -- back to echo created_at so clients never sort on photo EXIF alone.
        COALESCE(e.mutual_at, e.created_at) AS "mutualAt",
        e.photo_low_id AS "photoLowId",
        e.photo_high_id AS "photoHighId",
        e.user_low_id AS "userLowId",
        e.user_high_id AS "userHighId",
        pl.user_id AS "lowPhotoUserId",
        ph.user_id AS "highPhotoUserId",
        ${displayOrOriginalSql("pl", "lowBytes", "lowMime")},
        pl.country_code AS "lowCountry",
        pl.capture_country_code AS "lowCaptureCountry",
        pl.capture_country_source AS "lowCaptureCountrySource",
        pl.captured_at AS "lowCapturedAt",
        pl.created_at AS "lowCreatedAt",
        pl.theme AS "lowTheme",
        pl.emotion AS "lowEmotion",
        ${photoObjectKeySql("pl", "low")},
        ${displayOrOriginalSql("ph", "highBytes", "highMime")},
        ${photoObjectKeySql("ph", "high")},
        ph.country_code AS "highCountry",
        ph.capture_country_code AS "highCaptureCountry",
        ph.capture_country_source AS "highCaptureCountrySource",
        ph.captured_at AS "highCapturedAt",
        ph.created_at AS "highCreatedAt",
        ph.theme AS "highTheme",
        ph.emotion AS "highEmotion",
        ${pairVoteSql(user.id)}
      FROM echoes e
      JOIN photos pl ON pl.id = e.photo_low_id
      JOIN photos ph ON ph.id = e.photo_high_id
      WHERE e.state = 'mutual'
        AND (e.user_low_id = ${user.id} OR e.user_high_id = ${user.id})
      ORDER BY e.mutual_at DESC NULLS LAST, e.created_at DESC
    `);
    const echoes = (rows.rows as Array<Record<string, unknown>>).map((r) =>
      buildEchoCard(r, user.id),
    );
    res.json({ echoes });
  } catch (err) {
    req.log.error({ err }, "echoes mine failed");
    res.status(500).json({ error: "mine failed" });
  }
});

// ---- POST /api/echoes/:id/respond -----------------------------------------
// Body: { verdict: "same" | "different" }
// Caller must be the recipient side of the pending offer (i.e. one of the
// pair's users AND not the pendingFromUserId).
//   "same"      → flip to mutual
//   "different" → delete the row entirely (offer declined)
router.post("/echoes/:id/respond", echoWriteRateLimiter, async (req, res) => {
  try {
    const user = await resolveUserFromRequest(req);
    if (!user) {
      res.status(401).json({ error: "authentication required" });
      return;
    }
    const verdict = (req.body ?? {}).verdict;
    if (verdict !== "same" && verdict !== "different") {
      res.status(400).json({ error: "verdict must be 'same' or 'different'" });
      return;
    }
    const echoId = req.params.id;
    const found = await db
      .select()
      .from(echoesTable)
      .where(eq(echoesTable.id, echoId))
      .limit(1);
    const echo = found[0];
    if (!echo) {
      res.status(404).json({ error: "echo not found" });
      return;
    }
    // Authorisation: must be the recipient of the pending offer.
    const isParticipant =
      echo.userLowId === user.id || echo.userHighId === user.id;
    if (!isParticipant) {
      res.status(403).json({ error: "not your echo" });
      return;
    }
    if (echo.state !== "pending") {
      // Already mutual (or somehow declined). No-op.
      res.json({ ok: true, state: echo.state });
      return;
    }
    if (echo.pendingFromUserId === user.id) {
      // Trying to respond to your own offer — refuse.
      res.status(400).json({ error: "cannot respond to your own offer" });
      return;
    }

    if (verdict === "different") {
      await db.delete(echoesTable).where(eq(echoesTable.id, echoId));
      res.json({ ok: true, state: "declined" });
      return;
    }

    const pairPhotos = await db
      .select({ id: photosTable.id, userId: photosTable.userId })
      .from(photosTable)
      .where(
        or(
          eq(photosTable.id, echo.photoLowId),
          eq(photosTable.id, echo.photoHighId),
        ),
      );
    const sides = pairPhotoIdsForUser(
      {
        photoLowId: echo.photoLowId,
        photoHighId: echo.photoHighId,
        userLowId: echo.userLowId,
        userHighId: echo.userHighId,
        lowPhotoUserId:
          pairPhotos.find((p) => p.id === echo.photoLowId)?.userId ?? null,
        highPhotoUserId:
          pairPhotos.find((p) => p.id === echo.photoHighId)?.userId ?? null,
      },
      user.id,
    );

    // Flip to mutual and record the responder's same-vote so new Waves
    // have both vote rows. Historical inbox accepts still resolve
    // startedByMe from the initiator's remaining vote.
    await db.transaction(async (tx) => {
      await tx
        .update(echoesTable)
        .set({
          state: "mutual",
          pendingFromUserId: null,
          mutualAt: new Date(),
        })
        .where(eq(echoesTable.id, echoId));
      await tx
        .insert(votesTable)
        .values({
          voterUserId: user.id,
          photoId: sides.theirPhotoId,
          verdict: "same",
          voterPhotoId: sides.myPhotoId,
        })
        .onConflictDoUpdate({
          target: [votesTable.voterUserId, votesTable.photoId],
          set: {
            verdict: "same",
            voterPhotoId: sides.myPhotoId,
          },
        });
    });

    // The OTHER side of the pair (whoever made the original offer) is
    // the one who needs to know — the responder is already in-app. Fire
    // a "it's mutual!" push at them. Deep-link straight to the pair
    // view since the row is now mutual. Best-effort, never blocks.
    const otherUserId = sides.otherUserId;
    const waveLink = `/wave/${encodeURIComponent(echoId)}?reveal=1`;
    const pairLink = `/echo-pair?a=${encodeURIComponent(
      echo.photoLowId,
    )}&b=${encodeURIComponent(echo.photoHighId)}`;
    const mutualData = {
      deepLink: waveLink,
      legacyDeepLink: pairLink,
      waveId: echoId,
      echoId,
      state: "mutual" as const,
      reveal: "1",
      a: echo.photoLowId,
      b: echo.photoHighId,
    };
    void Promise.allSettled([
      sendPushToUser(otherUserId, {
        title: PUSH_COPY.mutual.title,
        body: PUSH_COPY.mutual.body,
        categoryId: PUSH_COPY.mutual.categoryId,
        data: mutualData,
      }),
      sendPushToUser(user.id, {
        title: PUSH_COPY.mutual.title,
        body: PUSH_COPY.mutual.body,
        categoryId: PUSH_COPY.mutual.categoryId,
        data: mutualData,
      }),
    ]).catch((err) => req.log.error({ err }, "echo push (respond) failed"));

    res.json({ ok: true, state: "mutual" });
  } catch (err) {
    req.log.error({ err }, "echo respond failed");
    res.status(500).json({ error: "respond failed" });
  }
});

// ---- POST /api/echoes/:id/undo --------------------------------------------
// Undo Wave, keep Ripple: demote mutual → pending so the pair leaves Waves
// caught and returns to the recipient's inbox (Ripples received / Make a wave).
// Does NOT delete the echo (unlike Pass / respond "different").
router.post("/echoes/:id/undo", echoWriteRateLimiter, async (req, res) => {
  try {
    const user = await resolveUserFromRequest(req);
    if (!user) {
      res.status(401).json({ error: "authentication required" });
      return;
    }
    const echoId = String(req.params.id ?? "");
    if (!echoId) {
      res.status(400).json({ error: "missing echo id" });
      return;
    }

    const result = await db.transaction(async (tx) => {
      const rows = await tx
        .select({
          id: echoesTable.id,
          photoLowId: echoesTable.photoLowId,
          photoHighId: echoesTable.photoHighId,
          userLowId: echoesTable.userLowId,
          userHighId: echoesTable.userHighId,
          state: echoesTable.state,
          pendingFromUserId: echoesTable.pendingFromUserId,
        })
        .from(echoesTable)
        .where(eq(echoesTable.id, echoId))
        .for("update");
      const echo = rows[0];
      if (!echo) return { status: 404 as const, error: "echo not found" };

      const isParticipant =
        echo.userLowId === user.id || echo.userHighId === user.id;
      if (!isParticipant) {
        return { status: 403 as const, error: "not your echo" };
      }

      const ownerRows = await tx
        .select({ id: photosTable.id, userId: photosTable.userId })
        .from(photosTable)
        .where(
          or(
            eq(photosTable.id, echo.photoLowId),
            eq(photosTable.id, echo.photoHighId),
          ),
        );
      const sides = pairPhotoIdsForUser(
        {
          photoLowId: echo.photoLowId,
          photoHighId: echo.photoHighId,
          userLowId: echo.userLowId,
          userHighId: echo.userHighId,
          lowPhotoUserId:
            ownerRows.find((p) => p.id === echo.photoLowId)?.userId ?? null,
          highPhotoUserId:
            ownerRows.find((p) => p.id === echo.photoHighId)?.userId ?? null,
        },
        user.id,
      );
      const otherUserId = sides.otherUserId;
      const myPhotoId = sides.myPhotoId;
      const theirPhotoId = sides.theirPhotoId;

      // Already pending with the other side as offerer — idempotent keep-Ripple.
      if (echo.state === "pending") {
        if (echo.pendingFromUserId === otherUserId) {
          return {
            status: 200 as const,
            body: { ok: true, state: "pending" as const, id: echo.id },
          };
        }
        return { status: 409 as const, error: "echo is not a Wave" };
      }

      if (echo.state !== "mutual") {
        return { status: 409 as const, error: "echo is not a Wave" };
      }

      // Prefer the original offerer: standing "same" vote on my photo, else
      // any standing "same" on either photo. Inbox accept often leaves only
      // the offerer's vote; vote↔vote mutual may have both.
      let offererUserId: string | null = null;
      const otherOnMine = await tx
        .select({ id: votesTable.id })
        .from(votesTable)
        .where(
          and(
            eq(votesTable.voterUserId, otherUserId),
            eq(votesTable.photoId, myPhotoId),
            eq(votesTable.verdict, "same"),
          ),
        )
        .limit(1);
      if (otherOnMine.length > 0) {
        offererUserId = otherUserId;
      } else {
        const meOnTheirs = await tx
          .select({ id: votesTable.id })
          .from(votesTable)
          .where(
            and(
              eq(votesTable.voterUserId, user.id),
              eq(votesTable.photoId, theirPhotoId),
              eq(votesTable.verdict, "same"),
            ),
          )
          .limit(1);
        if (meOnTheirs.length > 0) {
          // I was the offerer; undoing as offerer still returns the Ripple to
          // the other person as a pending offer from me.
          offererUserId = user.id;
        }
      }

      if (!offererUserId) {
        // No standing Ripple vote to restore — refuse rather than delete.
        return {
          status: 409 as const,
          error: "no standing Ripple to restore",
        };
      }

      // Drop my same-vote on their photo when present (no-op for inbox accept).
      await tx
        .delete(votesTable)
        .where(
          and(
            eq(votesTable.voterUserId, user.id),
            eq(votesTable.photoId, theirPhotoId),
            eq(votesTable.verdict, "same"),
          ),
        );

      await tx
        .update(echoesTable)
        .set({
          state: "pending",
          pendingFromUserId: offererUserId,
          mutualAt: null,
        })
        .where(eq(echoesTable.id, echo.id));

      return {
        status: 200 as const,
        body: { ok: true, state: "pending" as const, id: echo.id },
      };
    });

    if (result.status !== 200) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json(result.body);
  } catch (err) {
    req.log.error({ err }, "echo undo failed");
    res.status(500).json({ error: "undo failed" });
  }
});

// ---- GET /api/echoes/by-theme ---------------------------------------------
// Aggregate mutual echoes by theme. Returns counts only — the Discover
// feed uses this to overlay a real per-theme number on each card. No auth
// required (counts are public).
router.get("/echoes/by-theme", async (_req, res) => {
  try {
    const rows = await db.execute(sql`
      SELECT theme, COUNT(*)::int AS count
      FROM echoes
      WHERE state = 'mutual'
      GROUP BY theme
      ORDER BY count DESC
    `);
    const themes = (rows.rows as Array<Record<string, unknown>>).map((r) => ({
      theme: String(r.theme ?? ""),
      count: Number(r.count ?? 0),
    }));
    res.json({ themes });
  } catch (err) {
    res.status(500).json({ error: "aggregate failed" });
  }
});

// ---- GET /api/echoes/theme/:theme -----------------------------------------
// Every photo that participates in a mutual echo for the given theme. We
// flatten each pair into TWO photo entries (one per side), each carrying
// its own ID + the partner photo ID so the grid can deep-link straight
// to the read-only pair view. Returns up to 1000 entries (sane upper
// bound for one screen — we'll add cursor pagination if/when any single
// theme exceeds that volume).
router.get("/echoes/theme/:theme", async (req, res) => {
  try {
    const user = await resolveUserFromRequest(req);
    if (!user) {
      res.status(401).json({ error: "authentication required" });
      return;
    }
    const theme = String(req.params.theme).toLowerCase().trim();
    const rows = await db.execute(sql`
      WITH pair_rows AS (
        SELECT
          e.id AS echo_id,
          e.theme,
          e.mutual_at,
          e.photo_low_id,
          e.photo_high_id
        FROM echoes e
        INNER JOIN photos pl0 ON pl0.id = e.photo_low_id
        INNER JOIN photos ph0 ON ph0.id = e.photo_high_id
        WHERE e.state = 'mutual'
          AND e.theme = ${theme}
          AND pl0.status = 'active'
          AND ph0.status = 'active'
          AND pl0.report_count < ${REPORT_HIDE_THRESHOLD}
          AND ph0.report_count < ${REPORT_HIDE_THRESHOLD}
          AND (pl0.expires_at IS NULL OR pl0.expires_at > now())
          AND (ph0.expires_at IS NULL OR ph0.expires_at > now())
        ORDER BY e.mutual_at DESC NULLS LAST
        LIMIT 500
      )
      SELECT
        pr.echo_id AS "echoId",
        pr.theme AS theme,
        pr.mutual_at AS "mutualAt",
        pr.photo_low_id AS "photoLowId",
        pr.photo_high_id AS "photoHighId",
        ${displayOrOriginalSql("pl", "lowBytes", "lowMime")},
        ${photoObjectKeySql("pl", "low")},
        pl.country_code AS "lowCountry",
        pl.capture_country_code AS "lowCaptureCountry",
        pl.capture_country_source AS "lowCaptureCountrySource",
        pl.custom_audio_base64 AS "lowAudioB64",
        pl.custom_audio_mime AS "lowAudioMime",
        ${displayOrOriginalSql("ph", "highBytes", "highMime")},
        ${photoObjectKeySql("ph", "high")},
        ph.country_code AS "highCountry",
        ph.capture_country_code AS "highCaptureCountry",
        ph.capture_country_source AS "highCaptureCountrySource",
        ph.custom_audio_base64 AS "highAudioB64",
        ph.custom_audio_mime AS "highAudioMime"
      FROM pair_rows pr
      JOIN photos pl ON pl.id = pr.photo_low_id
      JOIN photos ph ON ph.id = pr.photo_high_id
    `);

    const photos: Array<{
      echoId: string;
      theme: string;
      mutualAt: string | Date | null;
      photo: {
        id: string;
        uri: string;
        countryCode: string | null;
        captureCountryCode: string | null;
        captureCountrySource: string | null;
        customAudioBase64: string | null;
        customAudioMime: string | null;
      };
      partnerPhotoId: string;
    }> = [];
    const sideSource = (raw: unknown) => {
      if (typeof raw !== "string") return null;
      const v = raw.trim().toLowerCase();
      return v === "gps" || v === "photo" || v === "fallback" ? v : null;
    };
    for (const raw of rows.rows as Array<Record<string, unknown>>) {
      const echoId = String(raw.echoId);
      const themeStr = String(raw.theme ?? "");
      const mutualAt = (raw.mutualAt as string | Date | null) ?? null;
      const lowId = String(raw.photoLowId);
      const highId = String(raw.photoHighId);
      const lowCapture =
        typeof raw.lowCaptureCountry === "string"
          ? raw.lowCaptureCountry.trim().toUpperCase()
          : null;
      const highCapture =
        typeof raw.highCaptureCountry === "string"
          ? raw.highCaptureCountry.trim().toUpperCase()
          : null;
      const lowDeclared =
        typeof raw.lowCountry === "string"
          ? raw.lowCountry.trim().toUpperCase()
          : null;
      const highDeclared =
        typeof raw.highCountry === "string"
          ? raw.highCountry.trim().toUpperCase()
          : null;
      const lowBytes = typeof raw.lowBytes === "string" ? raw.lowBytes : null;
      const highBytes = typeof raw.highBytes === "string" ? raw.highBytes : null;
      const [lowAudio, highAudio] = await Promise.all([
        loadEchoAudioFields({
          bytesBase64: (raw.lowAudioB64 as string | null) ?? null,
          mimeType: (raw.lowAudioMime as string | null) ?? null,
          objectKey: (raw.lowAudioKey as string | null) ?? null,
        }),
        loadEchoAudioFields({
          bytesBase64: (raw.highAudioB64 as string | null) ?? null,
          mimeType: (raw.highAudioMime as string | null) ?? null,
          objectKey: (raw.highAudioKey as string | null) ?? null,
        }),
      ]);
      photos.push({
        echoId,
        theme: themeStr,
        mutualAt,
        photo: {
          id: lowId,
          uri: resolveServedImageUri({
            objectKey: preferredImageKey(
              raw.lowDisplayKey as string | null,
              raw.lowOriginalKey as string | null,
            ),
            bytesBase64: lowBytes,
            mimeType: typeof raw.lowMime === "string" ? raw.lowMime : null,
          }),
          countryCode: lowDeclared,
          captureCountryCode: lowCapture,
          captureCountrySource: sideSource(raw.lowCaptureCountrySource),
          customAudioBase64: lowAudio.customAudioBase64,
          customAudioMime: lowAudio.customAudioMime,
        },
        partnerPhotoId: highId,
      });
      photos.push({
        echoId,
        theme: themeStr,
        mutualAt,
        photo: {
          id: highId,
          uri: resolveServedImageUri({
            objectKey: preferredImageKey(
              raw.highDisplayKey as string | null,
              raw.highOriginalKey as string | null,
            ),
            bytesBase64: highBytes,
            mimeType: typeof raw.highMime === "string" ? raw.highMime : null,
          }),
          countryCode: highDeclared,
          captureCountryCode: highCapture,
          captureCountrySource: sideSource(raw.highCaptureCountrySource),
          customAudioBase64: highAudio.customAudioBase64,
          customAudioMime: highAudio.customAudioMime,
        },
        partnerPhotoId: lowId,
      });
    }
    res.json({
      theme,
      // count = total pairs in this theme (matches /by-theme aggregation)
      count: Math.floor(photos.length / 2),
      photos,
    });
  } catch (err) {
    req.log.error({ err }, "echoes theme failed");
    res.status(500).json({ error: "theme failed" });
  }
});

// ---- GET /api/echoes/recent-waves -----------------------------------------
// Recent mutual waves for the Waves tab browse feed. Returns both sides of
// each pair (photo id + country only — images via /api/photos/:id/image).
router.get("/echoes/recent-waves", async (req, res) => {
  try {
    const limitRaw =
      typeof req.query.limit === "string" ? Number.parseInt(req.query.limit, 10) : 30;
    const limit = Number.isFinite(limitRaw)
      ? Math.min(60, Math.max(1, limitRaw))
      : 30;
    const viewer = await resolveUserFromRequest(req);
    const viewerId = viewer?.id ?? null;

    const rows = await db.execute(sql`
      SELECT
        e.id AS "echoId",
        e.theme AS theme,
        e.mutual_at AS "mutualAt",
        pl.id AS "lowId",
        pl.country_code AS "lowCountry",
        pl.capture_country_code AS "lowCaptureCountry",
        pl.capture_country_source AS "lowCaptureCountrySource",
        pl.captured_at AS "lowCapturedAt",
        pl.created_at AS "lowCreatedAt",
        pl.user_id AS "lowUserId",
        ph.id AS "highId",
        ph.country_code AS "highCountry",
        ph.capture_country_code AS "highCaptureCountry",
        ph.capture_country_source AS "highCaptureCountrySource",
        ph.captured_at AS "highCapturedAt",
        ph.created_at AS "highCreatedAt",
        ph.user_id AS "highUserId"
      FROM echoes e
      JOIN photos pl ON pl.id = e.photo_low_id
      JOIN photos ph ON ph.id = e.photo_high_id
      WHERE e.state = 'mutual'
        AND pl.status = 'active'
        AND ph.status = 'active'
        AND pl.report_count < ${REPORT_HIDE_THRESHOLD}
        AND ph.report_count < ${REPORT_HIDE_THRESHOLD}
        AND (pl.expires_at IS NULL OR pl.expires_at > now())
        AND (ph.expires_at IS NULL OR ph.expires_at > now())
      ORDER BY e.mutual_at DESC NULLS LAST, e.created_at DESC
      LIMIT ${limit * 2}
    `);

    const waves: Array<{
      echoId: string;
      theme: string;
      mutualAt: string | null;
      a: {
        id: string;
        countryCode: string | null;
        captureCountryCode: string | null;
        captureCountrySource: string | null;
        capturedAt: string | null;
        createdAt: string | null;
      };
      b: {
        id: string;
        countryCode: string | null;
        captureCountryCode: string | null;
        captureCountrySource: string | null;
        capturedAt: string | null;
        createdAt: string | null;
      };
    }> = [];

    for (const raw of rows.rows as Array<Record<string, unknown>>) {
      const echoId = String(raw.echoId ?? "");
      if (!echoId) continue;
      const lowUser = String(raw.lowUserId ?? "");
      const highUser = String(raw.highUserId ?? "");
      if (
        viewerId != null &&
        (viewerId === lowUser || viewerId === highUser)
      ) {
        continue;
      }
      const iso = (v: unknown) => {
        const s = typeof v === "string" ? v.trim().toUpperCase() : "";
        return s.length === 2 ? s : null;
      };
      const source = (v: unknown) => {
        if (typeof v !== "string") return null;
        const s = v.trim().toLowerCase();
        return s === "gps" || s === "photo" || s === "fallback" ? s : null;
      };
      waves.push({
        echoId,
        theme: String(raw.theme ?? ""),
        mutualAt: raw.mutualAt ? String(raw.mutualAt) : null,
        a: {
          id: String(raw.lowId),
          countryCode: iso(raw.lowCountry),
          captureCountryCode: iso(raw.lowCaptureCountry),
          captureCountrySource: source(raw.lowCaptureCountrySource),
          capturedAt: isoOrNull(raw.lowCapturedAt),
          createdAt: isoOrNull(raw.lowCreatedAt),
        },
        b: {
          id: String(raw.highId),
          countryCode: iso(raw.highCountry),
          captureCountryCode: iso(raw.highCaptureCountry),
          captureCountrySource: source(raw.highCaptureCountrySource),
          capturedAt: isoOrNull(raw.highCapturedAt),
          createdAt: isoOrNull(raw.highCreatedAt),
        },
      });
      if (waves.length >= limit) break;
    }

    res.setHeader("Cache-Control", "private, no-store, max-age=0");
    res.json({ waves });
  } catch (err) {
    req.log.error({ err }, "recent-waves failed");
    res.status(500).json({ error: "recent-waves failed" });
  }
});

// ---- GET /api/echoes/planet-waves -----------------------------------------
// All mutual Waves for the Planet tab "All waves" scope. Viewer-relative
// mine/theirs when the signed-in user is in the pair; otherwise canonical
// low/high ordering. Old app builds never call this — /echoes/mine unchanged.
router.get("/echoes/planet-waves", async (req, res) => {
  try {
    const user = await resolveUserFromRequest(req);
    if (!user) {
      res.status(401).json({ error: "authentication required" });
      return;
    }
    const limitRaw =
      typeof req.query.limit === "string" ? Number.parseInt(req.query.limit, 10) : 120;
    const limit = Number.isFinite(limitRaw)
      ? Math.min(200, Math.max(1, limitRaw))
      : 120;

    const rows = await db.execute(sql`
      SELECT
        e.id,
        e.state,
        e.theme,
        e.created_at AS "createdAt",
        COALESCE(e.mutual_at, e.created_at) AS "mutualAt",
        e.photo_low_id AS "photoLowId",
        e.photo_high_id AS "photoHighId",
        e.user_low_id AS "userLowId",
        e.user_high_id AS "userHighId",
        pl.user_id AS "lowPhotoUserId",
        ph.user_id AS "highPhotoUserId",
        ${displayOrOriginalSql("pl", "lowBytes", "lowMime")},
        pl.country_code AS "lowCountry",
        pl.capture_country_code AS "lowCaptureCountry",
        pl.capture_country_source AS "lowCaptureCountrySource",
        pl.captured_at AS "lowCapturedAt",
        pl.created_at AS "lowCreatedAt",
        pl.theme AS "lowTheme",
        pl.emotion AS "lowEmotion",
        ${photoObjectKeySql("pl", "low")},
        ${displayOrOriginalSql("ph", "highBytes", "highMime")},
        ${photoObjectKeySql("ph", "high")},
        ph.country_code AS "highCountry",
        ph.capture_country_code AS "highCaptureCountry",
        ph.capture_country_source AS "highCaptureCountrySource",
        ph.captured_at AS "highCapturedAt",
        ph.created_at AS "highCreatedAt",
        ph.theme AS "highTheme",
        ph.emotion AS "highEmotion",
        ${pairVoteSql(user.id)}
      FROM echoes e
      JOIN photos pl ON pl.id = e.photo_low_id
      JOIN photos ph ON ph.id = e.photo_high_id
      WHERE e.state = 'mutual'
        AND pl.status = 'active'
        AND ph.status = 'active'
        AND pl.id NOT LIKE 'stock_%'
        AND ph.id NOT LIKE 'stock_%'
        AND pl.id NOT LIKE 'atlas_global_seed_%'
        AND ph.id NOT LIKE 'atlas_global_seed_%'
      ORDER BY e.mutual_at DESC NULLS LAST, e.created_at DESC
      LIMIT ${limit}
    `);

    const echoes = (rows.rows as Array<Record<string, unknown>>).map((row) => {
      const { lowOwner, highOwner } = pairPhotoOwners(row);
      const viewerInvolved = lowOwner === user.id || highOwner === user.id;
      const frameUser = viewerInvolved ? user.id : lowOwner;
      const card = buildEchoCard(row, frameUser);
      return {
        ...card,
        viewerInvolved,
        startedByMe: viewerInvolved ? card.startedByMe : undefined,
        youSentFirst: viewerInvolved ? card.youSentFirst : undefined,
      };
    });
    res.setHeader("Cache-Control", "private, no-store, max-age=0");
    res.json({ echoes });
  } catch (err) {
    req.log.error({ err }, "planet-waves failed");
    res.status(500).json({ error: "planet-waves failed" });
  }
});

// ---- GET /api/echoes/mutual/:echoId ---------------------------------------
// One mutual Wave for Planet / Discover opens. Same read model as planet-waves;
// any signed-in user may view active mutual pairs (no GPS / email / tokens).
router.get("/echoes/mutual/:echoId", async (req, res) => {
  try {
    const user = await resolveUserFromRequest(req);
    if (!user) {
      res.status(401).json({ error: "authentication required" });
      return;
    }
    const echoId = typeof req.params.echoId === "string" ? req.params.echoId.trim() : "";
    if (!echoId) {
      res.status(400).json({ error: "echoId required" });
      return;
    }
    const rows = await db.execute(sql`
      SELECT
        e.id,
        e.state,
        e.theme,
        e.created_at AS "createdAt",
        COALESCE(e.mutual_at, e.created_at) AS "mutualAt",
        e.photo_low_id AS "photoLowId",
        e.photo_high_id AS "photoHighId",
        e.user_low_id AS "userLowId",
        e.user_high_id AS "userHighId",
        pl.user_id AS "lowPhotoUserId",
        ph.user_id AS "highPhotoUserId",
        ${displayOrOriginalSql("pl", "lowBytes", "lowMime")},
        pl.country_code AS "lowCountry",
        pl.capture_country_code AS "lowCaptureCountry",
        pl.capture_country_source AS "lowCaptureCountrySource",
        pl.captured_at AS "lowCapturedAt",
        pl.created_at AS "lowCreatedAt",
        pl.theme AS "lowTheme",
        pl.emotion AS "lowEmotion",
        ${photoObjectKeySql("pl", "low")},
        ${displayOrOriginalSql("ph", "highBytes", "highMime")},
        ${photoObjectKeySql("ph", "high")},
        ph.country_code AS "highCountry",
        ph.capture_country_code AS "highCaptureCountry",
        ph.capture_country_source AS "highCaptureCountrySource",
        ph.captured_at AS "highCapturedAt",
        ph.created_at AS "highCreatedAt",
        ph.theme AS "highTheme",
        ph.emotion AS "highEmotion",
        ${pairVoteSql(user.id)}
      FROM echoes e
      JOIN photos pl ON pl.id = e.photo_low_id
      JOIN photos ph ON ph.id = e.photo_high_id
      WHERE e.id = ${echoId}
        AND e.state = 'mutual'
        AND pl.status = 'active'
        AND ph.status = 'active'
        AND pl.id NOT LIKE 'stock_%'
        AND ph.id NOT LIKE 'stock_%'
        AND pl.id NOT LIKE 'atlas_global_seed_%'
        AND ph.id NOT LIKE 'atlas_global_seed_%'
      LIMIT 1
    `);
    const row = (rows.rows as Array<Record<string, unknown>>)[0];
    if (!row) {
      res.status(404).json({ error: "wave not found" });
      return;
    }
    const { lowOwner, highOwner } = pairPhotoOwners(row);
    const viewerInvolved = lowOwner === user.id || highOwner === user.id;
    const frameUser = viewerInvolved ? user.id : lowOwner;
    const card = buildEchoCard(row, frameUser);
    res.setHeader("Cache-Control", "private, no-store, max-age=0");
    res.json({
      echo: {
        ...card,
        viewerInvolved,
        startedByMe: viewerInvolved ? card.startedByMe : undefined,
        youSentFirst: viewerInvolved ? card.youSentFirst : undefined,
      },
    });
  } catch (err) {
    req.log.error({ err }, "echo mutual failed");
    res.status(500).json({ error: "mutual failed" });
  }
});

// ---- GET /api/echoes/pair?a=<id>&b=<id> -----------------------------------
// Read-only fetch of a specific photo pair, for the deep-link pair view.
// Confirms both photos exist and returns their imagery + countries. No
// reaction allowed from this endpoint.
router.get("/echoes/pair", async (req, res) => {
  try {
    const user = await resolveUserFromRequest(req);
    if (!user) {
      res.status(401).json({ error: "auth required" });
      return;
    }
    const aId = typeof req.query.a === "string" ? req.query.a : "";
    const bId = typeof req.query.b === "string" ? req.query.b : "";
    if (!aId || !bId) {
      res.status(400).json({ error: "a and b required" });
      return;
    }
    // Mutual-state guard: pending offers and arbitrary photo pairs are rejected.
    const { lowId, highId } = orderPair(aId, bId, null, null);
    const echoRows = await db
      .select({
        id: echoesTable.id,
        state: echoesTable.state,
        mutualAt: echoesTable.mutualAt,
      })
      .from(echoesTable)
      .where(
        and(
          eq(echoesTable.photoLowId, lowId),
          eq(echoesTable.photoHighId, highId),
        ),
      )
      .limit(1);
    const echoRow = echoRows[0];
    if (!echoRow || echoRow.state !== "mutual") {
      res.status(404).json({ error: "pair not found" });
      return;
    }
    const photos = await db
      .select({
        id: photosTable.id,
        userId: photosTable.userId,
        bytesBase64: sql<string | null>`CASE
          WHEN NULLIF(btrim(${photosTable.displayKey}), '') IS NOT NULL THEN NULL
          WHEN NULLIF(btrim(${photosTable.originalKey}), '') IS NOT NULL THEN NULL
          WHEN ${photosTable.displayBytesBase64} IS NOT NULL
           AND ${photosTable.displayBytesBase64} <> ''
          THEN ${photosTable.displayBytesBase64}
          ELSE ${photosTable.bytesBase64}
        END`,
        mimeType: sql<string>`CASE
          WHEN ${photosTable.displayBytesBase64} IS NOT NULL
           AND ${photosTable.displayBytesBase64} <> ''
          THEN COALESCE(NULLIF(${photosTable.displayMime}, ''), ${photosTable.mimeType})
          ELSE ${photosTable.mimeType}
        END`,
        displayKey: photosTable.displayKey,
        originalKey: photosTable.originalKey,
        audioKey: photosTable.audioKey,
        countryCode: photosTable.countryCode,
        captureCountryCode: photosTable.captureCountryCode,
        captureCountrySource: photosTable.captureCountrySource,
        capturedAt: photosTable.capturedAt,
        theme: photosTable.theme,
        emotion: photosTable.emotion,
        tags: photosTable.tags,
        musicGenre: photosTable.musicGenre,
        createdAt: photosTable.createdAt,
        customAudioBase64: photosTable.customAudioBase64,
        customAudioMime: photosTable.customAudioMime,
      })
      .from(photosTable)
      .where(or(eq(photosTable.id, aId), eq(photosTable.id, bId)));
    if (photos.length < 2) {
      res.status(404).json({ error: "pair not found" });
      return;
    }
    const a = photos.find((p) => p.id === aId);
    const b = photos.find((p) => p.id === bId);
    if (!a || !b) {
      res.status(404).json({ error: "pair not found" });
      return;
    }
    // Anonymity-preserving read model: we only return image bytes,
    // country codes, and theme — no usernames, device IDs, or emails — so
    // any signed-in user may view any *mutual* echo pair (this is what
    // powers the public Discover theme grids). The mutual-state guard
    // above prevents IDOR against pending offers / arbitrary photos.
    // Defensive fallback: any legacy mutual row missing a mutual_at
    // timestamp (column allows null at the DB level) shouldn't blank
    // out the "matched X ago" line in the UI. Fall back to the more
    // recent of the two photo createdAt's, which is a strict lower
    // bound on when this echo could have become mutual.
    const fallbackMutualAt =
      echoRow.mutualAt ??
      (a.createdAt && b.createdAt
        ? new Date(
            Math.max(
              new Date(a.createdAt).getTime(),
              new Date(b.createdAt).getTime(),
            ),
          )
        : null);
    const [aAudio, bAudio] = await Promise.all([
      loadEchoAudioFields({
        bytesBase64: a.customAudioBase64,
        mimeType: a.customAudioMime,
        objectKey: a.audioKey,
      }),
      loadEchoAudioFields({
        bytesBase64: b.customAudioBase64,
        mimeType: b.customAudioMime,
        objectKey: b.audioKey,
      }),
    ]);
    const sideJson = (
      photo: typeof a,
      audio: { customAudioBase64: string | null; customAudioMime: string | null },
    ) => ({
      id: photo.id,
      uri: resolveServedImageUri({
        objectKey: preferredImageKey(photo.displayKey, photo.originalKey),
        bytesBase64: photo.bytesBase64,
        mimeType: photo.mimeType,
      }),
      countryCode: photo.countryCode,
      captureCountryCode: photo.captureCountryCode,
      captureCountrySource: photo.captureCountrySource,
      capturedAt: photo.capturedAt,
      theme: photo.theme,
      emotion: photo.emotion,
      tags: photo.tags ?? [],
      musicGenre: photo.musicGenre,
      createdAt: photo.createdAt,
      customAudioBase64: audio.customAudioBase64,
      customAudioMime: audio.customAudioMime,
    });
    res.json({
      mutualAt: fallbackMutualAt,
      a: sideJson(a, aAudio),
      b: sideJson(b, bAudio),
    });
  } catch (err) {
    req.log.error({ err }, "echo pair failed");
    res.status(500).json({ error: "pair failed" });
  }
});

export default router;
