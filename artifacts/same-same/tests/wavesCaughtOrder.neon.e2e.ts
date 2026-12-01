/**
 * Neon br-ancient-pine-aqwxwgt2 only. Uses pg directly (no drizzle from same-same).
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";
import { waveFromCard } from "../backend/http";
import { buildWavesCaught } from "../core/waveCaught";
import { mergeWaves, sortWaves, upsertWave } from "../core/waves";
import type { Wave } from "../core/types";

const databaseUrl = process.env.DATABASE_URL?.trim() ?? "";
const require = createRequire(import.meta.url);
const { Client } = require("/agent/repos/samewave/node_modules/.pnpm/pg@8.20.0/node_modules/pg") as typeof import("pg");

test("(b)+(c) Neon pg: newest left; live jump; corrupt repair", async (t) => {
  if (!databaseUrl) {
    t.skip("DATABASE_URL unset");
    return;
  }
  if (
    /prod|production/i.test(databaseUrl) &&
    !/ancient-pine|aqwxwgt2|gentle-surf-aqneew78|localhost|127\.0\.0\.1/i.test(databaseUrl)
  ) {
    t.skip("Refusing production-looking DATABASE_URL");
    return;
  }

  const c = new Client({ connectionString: databaseUrl, ssl: { rejectUnauthorized: false } });
  await c.connect();
  const tag = randomUUID().replace(/-/g, "").slice(0, 12);

  try {
    const me = (
      await c.query(
        `INSERT INTO users (auth_id, device_id, country_code) VALUES ($1,NULL,'GB') RETURNING id`,
        [`user_test_order_me_${tag}`],
      )
    ).rows[0] as { id: string };

    const others: string[] = [];
    for (let i = 0; i < 4; i++) {
      const row = (
        await c.query(
          `INSERT INTO users (auth_id, device_id, country_code) VALUES ($1,NULL,'FR') RETURNING id`,
          [`user_test_order_o${i}_${tag}`],
        )
      ).rows[0] as { id: string };
      others.push(row.id);
    }

    const myPhoto = (
      await c.query(
        `INSERT INTO photos (user_id, mime_type, theme, country_code, capture_country_code, captured_at)
         VALUES ($1,'image/jpeg','coffee','GB','GB',$2) RETURNING id`,
        [me.id, new Date("2019-05-01T00:00:00.000Z")],
      )
    ).rows[0] as { id: string };

    const theirPhotos: string[] = [];
    for (let i = 0; i < 4; i++) {
      const row = (
        await c.query(
          `INSERT INTO photos (user_id, mime_type, theme, country_code, capture_country_code, captured_at)
           VALUES ($1,'image/jpeg','coffee','FR','FR',$2) RETURNING id`,
          [others[i], new Date("2018-01-01T00:00:00.000Z")],
        )
      ).rows[0] as { id: string };
      theirPhotos.push(row.id);
    }

    const catchTimes = [
      new Date("2026-11-01T10:00:00.000Z"),
      new Date("2026-11-15T10:00:00.000Z"),
      new Date("2026-11-28T10:00:00.000Z"),
    ];
    const echoIds: string[] = [];
    for (let i = 0; i < 3; i++) {
      const theirId = theirPhotos[i]!;
      const [lowId, highId] = myPhoto.id < theirId ? [myPhoto.id, theirId] : [theirId, myPhoto.id];
      const [lowUser, highUser] = myPhoto.id < theirId ? [me.id, others[i]!] : [others[i]!, me.id];
      const row = (
        await c.query(
          `INSERT INTO echoes (photo_low_id, photo_high_id, user_low_id, user_high_id, theme, state, pending_from_user_id, mutual_at)
           VALUES ($1,$2,$3,$4,'coffee','mutual',NULL,$5) RETURNING id`,
          [lowId, highId, lowUser, highUser, catchTimes[i]],
        )
      ).rows[0] as { id: string };
      echoIds.push(row.id);
    }

    const rows = await c.query(
      `SELECT e.id, e.created_at AS "createdAt", COALESCE(e.mutual_at, e.created_at) AS "mutualAt",
              e.user_low_id AS "userLowId", e.photo_low_id AS "photoLowId", e.photo_high_id AS "photoHighId",
              pl.country_code AS "lowCountry", pl.capture_country_code AS "lowCaptureCountry",
              pl.capture_country_source AS "lowCaptureCountrySource", pl.captured_at AS "lowCapturedAt",
              pl.created_at AS "lowCreatedAt", pl.theme AS "lowTheme", pl.emotion AS "lowEmotion",
              ph.country_code AS "highCountry", ph.capture_country_code AS "highCaptureCountry",
              ph.capture_country_source AS "highCaptureCountrySource", ph.captured_at AS "highCapturedAt",
              ph.created_at AS "highCreatedAt", ph.theme AS "highTheme", ph.emotion AS "highEmotion"
       FROM echoes e
       JOIN photos pl ON pl.id = e.photo_low_id
       JOIN photos ph ON ph.id = e.photo_high_id
       WHERE e.state = 'mutual' AND (e.user_low_id = $1 OR e.user_high_id = $1) AND e.id = ANY($2::varchar[])
       ORDER BY e.mutual_at DESC NULLS LAST, e.created_at DESC`,
      [me.id, echoIds],
    );

    const cards = rows.rows.map((r: Record<string, unknown>) => {
      const lowId = String(r.userLowId);
      const lowSide = {
        id: String(r.photoLowId),
        uri: `/api/photos/${r.photoLowId}/image`,
        countryCode: (r.lowCaptureCountry as string) ?? (r.lowCountry as string),
        captureCountryCode: r.lowCaptureCountry,
        captureCountrySource: r.lowCaptureCountrySource,
        capturedAt: r.lowCapturedAt,
        createdAt: r.lowCreatedAt,
        theme: String(r.lowTheme ?? ""),
        emotion: r.lowEmotion as string | null,
      };
      const highSide = {
        id: String(r.photoHighId),
        uri: `/api/photos/${r.photoHighId}/image`,
        countryCode: (r.highCaptureCountry as string) ?? (r.highCountry as string),
        captureCountryCode: r.highCaptureCountry,
        captureCountrySource: r.highCaptureCountrySource,
        capturedAt: r.highCapturedAt,
        createdAt: r.highCreatedAt,
        theme: String(r.highTheme ?? ""),
        emotion: r.highEmotion as string | null,
      };
      return {
        id: String(r.id),
        createdAt: r.createdAt,
        mutualAt: r.mutualAt,
        mine: lowId === me.id ? lowSide : highSide,
        theirs: lowId === me.id ? highSide : lowSide,
      };
    });

    const waves = cards.map((c) => waveFromCard(c)).filter((w): w is Wave => w != null);
    assert.equal(waves.length, 3);
    const ordered = sortWaves(waves);
    const strip = buildWavesCaught({ waves: ordered });
    assert.deepEqual(
      strip.map((i) => i.id),
      [echoIds[2], echoIds[1], echoIds[0]],
    );

    const liveCatch = "2026-12-01T20:55:00.000Z";
    const fourthTheir = theirPhotos[3]!;
    const [low4, high4] = myPhoto.id < fourthTheir ? [myPhoto.id, fourthTheir] : [fourthTheir, myPhoto.id];
    const [lowUser4, highUser4] = myPhoto.id < fourthTheir ? [me.id, others[3]!] : [others[3]!, me.id];
    const liveEcho = (
      await c.query(
        `INSERT INTO echoes (photo_low_id, photo_high_id, user_low_id, user_high_id, theme, state, pending_from_user_id, mutual_at)
         VALUES ($1,$2,$3,$4,'coffee','mutual',NULL,$5) RETURNING id`,
        [low4, high4, lowUser4, highUser4, new Date(liveCatch)],
      )
    ).rows[0] as { id: string };

    const optimistic: Wave = {
      id: liveEcho.id,
      formedAt: liveCatch,
      mine: { photoId: myPhoto.id, uri: null, countryCode: "GB", takenAt: null },
      theirs: { photoId: fourthTheir, uri: null, countryCode: "FR", takenAt: null },
    };
    assert.equal(upsertWave(ordered, optimistic)[0]!.id, liveEcho.id);

    const oldestId = echoIds[0]!;
    const serverOldest = ordered.find((w) => w.id === oldestId)!.formedAt;
    const corrupted = ordered.map((w) =>
      w.id === oldestId ? { ...w, formedAt: liveCatch } : w,
    );
    const repaired = mergeWaves(corrupted, ordered, Date.parse(liveCatch), {
      rememberedAtById: new Map([[oldestId, Date.parse(liveCatch)]]),
    });
    assert.equal(repaired.find((w) => w.id === oldestId)!.formedAt, serverOldest);
    assert.equal(repaired[repaired.length - 1]!.id, oldestId);

    const liveStrip = buildWavesCaught({ waves: upsertWave(repaired, optimistic) });
    assert.equal(liveStrip[0]!.id, liveEcho.id);

    writeFileSync(
      "/opt/cursor/artifacts/waves-caught-neon-e2e-dump.json",
      JSON.stringify(
        {
          check: "b-neon-e2e + c-live-jump + corrupt-repair",
          branch: "br-ancient-pine-aqwxwgt2",
          serverOrderLeftToRight: strip.map((i) => i.id),
          liveJumpLeftToRight: liveStrip.map((i, index) => ({ index, id: i.id, at: i.at })),
          passServer: true,
          passLiveJump: true,
          passCorruptRepair: true,
        },
        null,
        2,
      ),
    );

    await c.query(`DELETE FROM users WHERE id = ANY($1::varchar[])`, [
      [me.id, ...others],
    ]);
  } finally {
    await c.end();
  }
});
