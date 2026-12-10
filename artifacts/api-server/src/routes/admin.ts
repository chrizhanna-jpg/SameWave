import { Router, type IRouter } from "express";
import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import { imageTelemetryTotals } from "./telemetry";
import { rejectIfNotModerator } from "../lib/moderator";
import {
  DEFAULT_MATCHING_CONFIG,
  getMatchingConfig,
  matchingConfigPublicBody,
  resetMatchingSettings,
  saveMatchingSettings,
  validateMatchingConfigInput,
} from "../lib/matchingConfig";
import {
  getMatchPresentationByUser,
  getMatchPresentationStats,
  shortUserLabel,
} from "../lib/matchPresentation";
import {
  clearDailyTopicOverride,
  setDailyTopicOverride,
} from "../lib/dailyTopicOverride";
import { resolveDailyTopicAdmin } from "../lib/dailyTopicResolve";
import {
  clearAndroidLatestOverride,
  getAndroidLatestOverrideAdmin,
  setAndroidLatestOverride,
} from "../lib/androidLatestOverride";
import {
  getPresetCatalogAdmin,
  setCatalogEmotionActive,
  setCatalogTopicActive,
  upsertCatalogEmotion,
  upsertCatalogTopic,
} from "../lib/presetCatalog";
import {
  getFeelingsCatalogAdmin,
  setCatalogFeelingActive,
  upsertCatalogFeeling,
} from "../lib/feelingsCatalog";
import {
  moderatorUsernameFromRequest,
  recordModerationAudit,
} from "../lib/moderationAuth";
import {
  batchPhotoEchoMatches,
  batchPhotoEchoTags,
  listModerationUploadsByUserIds,
  PHOTO_THUMB_AVAILABLE_SQL,
} from "../lib/moderationPhotoDisplay";
import { fetchModerationUploadSummary } from "../lib/moderationUploadSummary";
import {
  keepReportedPhoto,
  listReportedPhotos,
  loadReportedPhotoThumb,
  removeReportedPhoto,
  REPORT_HIDE_THRESHOLD,
} from "../lib/reportedPhotos";

const router: IRouter = Router();

// ---- GET /api/admin/stats -------------------------------------------------
// Platform totals. Moderator session (or allowlisted / break-glass paths).
router.get("/admin/stats", async (req, res) => {
  if (await rejectIfNotModerator(req, res)) return;
  try {
    const userRows = await db.execute(sql`
      SELECT
        count(*)::int AS total,
        count(*) FILTER (
          WHERE id NOT LIKE 'stock_%' AND id NOT LIKE 'atlas_global_seed_%'
        )::int AS real_users,
        count(*) FILTER (WHERE id LIKE 'stock_%')::int AS stock_synthetic_users,
        count(*) FILTER (WHERE id LIKE 'atlas_global_seed_%')::int AS demo_synthetic_users,
        count(*) FILTER (
          WHERE auth_id IS NOT NULL
            AND id NOT LIKE 'stock_%'
            AND id NOT LIKE 'atlas_global_seed_%'
        )::int AS signed_in,
        count(*) FILTER (
          WHERE is_pro = true
            AND id NOT LIKE 'stock_%'
            AND id NOT LIKE 'atlas_global_seed_%'
        )::int AS pro
      FROM users
    `);
    const photoRows = await db.execute(sql`
      SELECT
        count(*)::int AS total,
        count(*) FILTER (WHERE status = 'active')::int AS active,
        count(*) FILTER (
          WHERE status = 'active'
            AND id NOT LIKE 'stock_%'
            AND id NOT LIKE 'atlas_global_seed_%'
        )::int AS user_uploads_active,
        count(*) FILTER (
          WHERE status = 'active' AND id LIKE 'stock_%'
        )::int AS stock_active,
        count(*) FILTER (
          WHERE status = 'active' AND id LIKE 'atlas_global_seed_%'
        )::int AS atlas_demo_active,
        count(*) FILTER (
          WHERE id NOT LIKE 'stock_%' AND id NOT LIKE 'atlas_global_seed_%'
        )::int AS user_uploads_all,
        count(*) FILTER (WHERE id LIKE 'stock_%')::int AS stock_all,
        count(*) FILTER (WHERE id LIKE 'atlas_global_seed_%')::int AS atlas_demo_all
      FROM photos
    `);
    const u = (userRows.rows[0] ?? {}) as Record<string, unknown>;
    const p = (photoRows.rows[0] ?? {}) as Record<string, unknown>;
    res.set("Cache-Control", "private, no-store");
    res.json({
      users: {
        total: Number(u.total ?? 0),
        real: Number(u.real_users ?? 0),
        stockSynthetic: Number(u.stock_synthetic_users ?? 0),
        atlasDemoSynthetic: Number(u.demo_synthetic_users ?? 0),
        signedIn: Number(u.signed_in ?? 0),
        pro: Number(u.pro ?? 0),
      },
      photos: {
        total: Number(p.total ?? 0),
        active: Number(p.active ?? 0),
        userUploadsActive: Number(p.user_uploads_active ?? 0),
        stockActive: Number(p.stock_active ?? 0),
        atlasDemoActive: Number(p.atlas_demo_active ?? 0),
        userUploadsAll: Number(p.user_uploads_all ?? 0),
        stockAll: Number(p.stock_all ?? 0),
        atlasDemoAll: Number(p.atlas_demo_all ?? 0),
      },
      clientBundle: {
        sampleDeckPhotos: 28,
        note: "Sample deck photos are hardcoded Unsplash URLs in the app — not stored in Postgres.",
      },
      imageTelemetry: {
        ...imageTelemetryTotals,
        cacheHitRate:
          imageTelemetryTotals.cacheHit + imageTelemetryTotals.cacheMiss > 0
            ? imageTelemetryTotals.cacheHit /
              (imageTelemetryTotals.cacheHit + imageTelemetryTotals.cacheMiss)
            : null,
        sampleCacheHitRate:
          imageTelemetryTotals.sampleCacheHit + imageTelemetryTotals.sampleCacheMiss > 0
            ? imageTelemetryTotals.sampleCacheHit /
              (imageTelemetryTotals.sampleCacheHit +
                imageTelemetryTotals.sampleCacheMiss)
            : null,
        userCacheHitRate:
          imageTelemetryTotals.userCacheHit + imageTelemetryTotals.userCacheMiss > 0
            ? imageTelemetryTotals.userCacheHit /
              (imageTelemetryTotals.userCacheHit + imageTelemetryTotals.userCacheMiss)
            : null,
      },
      fetchedAt: new Date().toISOString(),
    });
  } catch (err) {
    req.log.error({ err }, "admin stats failed");
    res.status(500).json({ error: "admin stats failed" });
  }
});

// ---- GET /api/admin/activity ----------------------------------------------
// Near-real-time posts + active users (country-level only). Moderators only.
router.get("/admin/activity", async (req, res) => {
  if (await rejectIfNotModerator(req, res)) return;
  try {
    const postRows = await db.execute(sql`
      SELECT
        p.id AS photo_id,
        p.user_id AS user_id,
        p.theme AS theme,
        p.emotion AS emotion,
        p.created_at AS created_at,
        p.country_code AS post_country,
        p.capture_country_code AS capture_country,
        u.country_code AS home_country,
        ${PHOTO_THUMB_AVAILABLE_SQL} AS thumb_available
      FROM photos p
      JOIN users u ON u.id = p.user_id
      WHERE p.status = 'active'
        AND p.id NOT LIKE 'stock_%'
        AND p.id NOT LIKE 'atlas_global_seed_%'
        AND p.user_id NOT LIKE 'stock_%'
        AND p.user_id NOT LIKE 'atlas_global_seed_%'
      ORDER BY p.created_at DESC
      LIMIT 200
    `);

    const [userRows, uploadSummary] = await Promise.all([
      db.execute(sql`
      SELECT
        u.id AS user_id,
        u.country_code AS home_country,
        max(p.created_at) AS last_post_at,
        count(*)::int AS post_count
      FROM photos p
      JOIN users u ON u.id = p.user_id
      WHERE p.status = 'active'
        AND p.created_at > now() - interval '7 days'
        AND p.id NOT LIKE 'stock_%'
        AND p.id NOT LIKE 'atlas_global_seed_%'
        AND p.user_id NOT LIKE 'stock_%'
        AND p.user_id NOT LIKE 'atlas_global_seed_%'
      GROUP BY u.id, u.country_code
      ORDER BY last_post_at DESC
      LIMIT 40
    `),
      fetchModerationUploadSummary(),
    ]);

    const posts = postRows.rows.map((raw) => {
      const r = raw as Record<string, unknown>;
      return {
        photoId: String(r.photo_id ?? ""),
        userId: String(r.user_id ?? ""),
        userLabel: shortUserLabel(String(r.user_id ?? "")),
        theme: String(r.theme ?? ""),
        emotion: r.emotion ? String(r.emotion) : null,
        createdAt:
          r.created_at instanceof Date
            ? r.created_at.toISOString()
            : String(r.created_at ?? ""),
        homeCountry: r.home_country ? String(r.home_country) : null,
        captureCountry: r.capture_country ? String(r.capture_country) : null,
        postCountry: r.post_country ? String(r.post_country) : null,
        thumbAvailable: Boolean(r.thumb_available),
      };
    });

    const users = userRows.rows.map((raw) => {
      const r = raw as Record<string, unknown>;
      return {
        userLabel: shortUserLabel(String(r.user_id ?? "")),
        homeCountry: r.home_country ? String(r.home_country) : null,
        lastPostAt:
          r.last_post_at instanceof Date
            ? r.last_post_at.toISOString()
            : String(r.last_post_at ?? ""),
        postCount: Number(r.post_count ?? 0),
      };
    });

    res.set("Cache-Control", "private, no-store");
    res.json({
      posts,
      users,
      uploadSummary,
      fetchedAt: new Date().toISOString(),
    });
  } catch (err) {
    req.log.error({ err }, "admin activity failed");
    res.status(500).json({ error: "activity failed" });
  }
});

// ---- GET /api/admin/topic-suggestions -------------------------------------
// Aggregated Something else themes (`s:…`) not yet approved/dismissed.
router.get("/admin/topic-suggestions", async (req, res) => {
  if (await rejectIfNotModerator(req, res)) return;
  try {
    const rows = await db.execute(sql`
      SELECT
        p.theme AS theme,
        count(*)::int AS count,
        max(p.created_at) AS last_at,
        array_remove(array_agg(DISTINCT u.country_code), NULL) AS home_countries
      FROM photos p
      JOIN users u ON u.id = p.user_id
      WHERE p.status = 'active'
        AND lower(trim(p.theme)) LIKE 's:%'
        AND p.id NOT LIKE 'stock_%'
        AND p.id NOT LIKE 'atlas_global_seed_%'
      GROUP BY p.theme
      ORDER BY last_at DESC
      LIMIT 100
    `);

    const approved = await db.execute(sql`
      SELECT word FROM theme_catalog WHERE kind = 'theme'
    `);
    const dismissed = await db.execute(sql`
      SELECT word FROM submitted_word_dismissed WHERE kind = 'theme'
    `);
    const excluded = new Set<string>([
      ...approved.rows.map((r) => String((r as Record<string, unknown>).word ?? "")),
      ...dismissed.rows.map((r) => String((r as Record<string, unknown>).word ?? "")),
    ]);

    const suggestions = rows.rows
      .map((raw) => {
        const r = raw as Record<string, unknown>;
        const theme = String(r.theme ?? "").trim();
        const label = theme.toLowerCase().startsWith("s:")
          ? theme.slice(2).trim()
          : theme;
        const word = label.toLowerCase();
        return {
          theme,
          label,
          word,
          count: Number(r.count ?? 0),
          lastAt:
            r.last_at instanceof Date
              ? r.last_at.toISOString()
              : String(r.last_at ?? ""),
          homeCountries: Array.isArray(r.home_countries)
            ? (r.home_countries as unknown[]).map(String).filter(Boolean)
            : [],
        };
      })
      .filter((s) => s.label && !excluded.has(s.word));

    res.set("Cache-Control", "private, no-store");
    res.json({ suggestions, fetchedAt: new Date().toISOString() });
  } catch (err) {
    req.log.error({ err }, "admin topic suggestions failed");
    res.status(500).json({ error: "topic suggestions failed" });
  }
});

// ---- GET /api/admin/matching ----------------------------------------------
// Resolved Match ranking config (DB → env → defaults) for the dashboard.
router.get("/admin/matching", async (req, res) => {
  if (await rejectIfNotModerator(req, res)) return;
  try {
    const resolved = await getMatchingConfig(process.env, { bypassCache: true });
    res.set("Cache-Control", "private, no-store");
    res.json({
      ...matchingConfigPublicBody(resolved),
      source: resolved.source,
      updatedAt: resolved.updatedAt ?? null,
      defaults: matchingConfigPublicBody(DEFAULT_MATCHING_CONFIG),
    });
  } catch (err) {
    req.log.error({ err }, "admin matching get failed");
    res.status(500).json({ error: "matching config failed" });
  }
});

// ---- PUT /api/admin/matching ----------------------------------------------
router.put("/admin/matching", async (req, res) => {
  if (await rejectIfNotModerator(req, res)) return;
  const parsed = validateMatchingConfigInput(req.body);
  if (!parsed.ok) {
    res.status(400).json({ error: parsed.error });
    return;
  }
  try {
    const saved = await saveMatchingSettings(parsed.config);
    const who = moderatorUsernameFromRequest(req) || "moderator";
    recordModerationAudit({
      username: who,
      action: "matching-save",
      detail: `showAll=${saved.showAll}`,
    });
    res.set("Cache-Control", "private, no-store");
    res.json({
      ...matchingConfigPublicBody(saved),
      source: saved.source,
      updatedAt: saved.updatedAt ?? null,
    });
  } catch (err) {
    req.log.error({ err }, "admin matching save failed");
    res.status(500).json({ error: "matching save failed" });
  }
});

// ---- POST /api/admin/matching/reset ---------------------------------------
router.post("/admin/matching/reset", async (req, res) => {
  if (await rejectIfNotModerator(req, res)) return;
  try {
    const resolved = await resetMatchingSettings();
    const who = moderatorUsernameFromRequest(req) || "moderator";
    recordModerationAudit({
      username: who,
      action: "matching-reset",
      detail: `source=${resolved.source}`,
    });
    res.set("Cache-Control", "private, no-store");
    res.json({
      ...matchingConfigPublicBody(resolved),
      source: resolved.source,
      updatedAt: resolved.updatedAt ?? null,
    });
  } catch (err) {
    req.log.error({ err }, "admin matching reset failed");
    res.status(500).json({ error: "matching reset failed" });
  }
});

// ---- GET /api/admin/match-presentation ------------------------------------
// Photos sent to phones via Match candidates API (not confirmed views),
// plus per-viewer table (photos sent / Ripples / Waves). Moderators only.
router.get("/admin/match-presentation", async (req, res) => {
  if (await rejectIfNotModerator(req, res)) return;
  try {
    const [stats, byUser] = await Promise.all([
      getMatchPresentationStats(),
      getMatchPresentationByUser(100),
    ]);
    const uploadsMap = await listModerationUploadsByUserIds(
      byUser.map((row) => row.userId),
    );
    const byUserWithUploads = byUser.map((row) => ({
      ...row,
      uploads: uploadsMap.get(row.userId) ?? [],
    }));
    res.set("Cache-Control", "private, no-store");
    res.json({
      ...stats,
      byUser: byUserWithUploads,
      byUserNote:
        "Per viewer: Match photos returned by /photos/candidates (today / 7d / all-time). Ripples sent = same votes; Ripples received = pending inbox offers; Waves = mutual echoes. No emails.",
      fetchedAt: new Date().toISOString(),
    });
  } catch (err) {
    req.log.error({ err }, "admin match presentation failed");
    res.status(500).json({ error: "match presentation failed" });
  }
});

// ---- GET /api/admin/daily-topic -------------------------------------------
// Moderator Daily topic override (stays until cleared).
router.get("/admin/daily-topic", async (req, res) => {
  if (await rejectIfNotModerator(req, res)) return;
  try {
    const body = await resolveDailyTopicAdmin();
    res.set("Cache-Control", "private, no-store");
    res.json(body);
  } catch (err) {
    req.log.error({ err }, "admin daily topic get failed");
    res.status(500).json({ error: "daily topic failed" });
  }
});

// ---- PUT /api/admin/daily-topic -------------------------------------------
router.put("/admin/daily-topic", async (req, res) => {
  if (await rejectIfNotModerator(req, res)) return;
  const topicId =
    typeof (req.body as { topicId?: unknown })?.topicId === "string"
      ? (req.body as { topicId: string }).topicId
      : "";
  const result = await setDailyTopicOverride(topicId);
  if ("error" in result) {
    res.status(result.error === "unknown topic id" ? 400 : 500).json(result);
    return;
  }
  const who = moderatorUsernameFromRequest(req) || "moderator";
  recordModerationAudit({
    username: who,
    action: "daily-topic-set",
    detail: result.overrideTopicId ?? "",
    label: result.label ?? undefined,
  });
  const body = await resolveDailyTopicAdmin();
  res.set("Cache-Control", "private, no-store");
  res.json(body);
});

// ---- DELETE /api/admin/daily-topic ----------------------------------------
router.delete("/admin/daily-topic", async (req, res) => {
  if (await rejectIfNotModerator(req, res)) return;
  const result = await clearDailyTopicOverride();
  if ("error" in result) {
    res.status(500).json(result);
    return;
  }
  const who = moderatorUsernameFromRequest(req) || "moderator";
  recordModerationAudit({
    username: who,
    action: "daily-topic-clear",
    detail: "cleared",
  });
  const body = await resolveDailyTopicAdmin();
  res.set("Cache-Control", "private, no-store");
  res.json(body);
});

// ---- GET /api/admin/android-latest ----------------------------------------
// Moderator Android latestVersionCode for in-app update banner.
router.get("/admin/android-latest", async (req, res) => {
  if (await rejectIfNotModerator(req, res)) return;
  try {
    const body = await getAndroidLatestOverrideAdmin();
    res.set("Cache-Control", "private, no-store");
    res.json(body);
  } catch (err) {
    req.log.error({ err }, "admin android latest get failed");
    res.status(500).json({ error: "android latest failed" });
  }
});

// ---- PUT /api/admin/android-latest ----------------------------------------
router.put("/admin/android-latest", async (req, res) => {
  if (await rejectIfNotModerator(req, res)) return;
  const body = (req.body ?? {}) as {
    versionCode?: unknown;
    versionName?: unknown;
    updateMessage?: unknown;
  };
  const result = await setAndroidLatestOverride({
    versionCode: body.versionCode,
    versionName: body.versionName,
    updateMessage: body.updateMessage,
  });
  if ("error" in result) {
    res
      .status(result.error.includes("versionCode") ? 400 : 500)
      .json(result);
    return;
  }
  const who = moderatorUsernameFromRequest(req) || "moderator";
  recordModerationAudit({
    username: who,
    action: "android-latest-set",
    detail: String(result.versionCode ?? ""),
    label: result.versionName ?? undefined,
  });
  res.set("Cache-Control", "private, no-store");
  res.json(result);
});

// ---- DELETE /api/admin/android-latest -------------------------------------
router.delete("/admin/android-latest", async (req, res) => {
  if (await rejectIfNotModerator(req, res)) return;
  const result = await clearAndroidLatestOverride();
  if ("error" in result) {
    res.status(500).json(result);
    return;
  }
  const who = moderatorUsernameFromRequest(req) || "moderator";
  recordModerationAudit({
    username: who,
    action: "android-latest-clear",
    detail: "cleared",
  });
  res.set("Cache-Control", "private, no-store");
  res.json(result);
});

// ---- GET /api/admin/catalog -----------------------------------------------
// Extra Topics + Feelings (no seed — Chris adds entries).
router.get("/admin/catalog", async (req, res) => {
  if (await rejectIfNotModerator(req, res)) return;
  try {
    const [body, feelings] = await Promise.all([
      getPresetCatalogAdmin(),
      getFeelingsCatalogAdmin(),
    ]);
    res.set("Cache-Control", "private, no-store");
    res.json({ ...body, feelings });
  } catch (err) {
    req.log.error({ err }, "admin catalog get failed");
    res.status(500).json({ error: "catalog failed" });
  }
});

// ---- PUT /api/admin/catalog/topics ----------------------------------------
router.put("/admin/catalog/topics", async (req, res) => {
  if (await rejectIfNotModerator(req, res)) return;
  const body = (req.body ?? {}) as Record<string, unknown>;
  const result = await upsertCatalogTopic({
    id: typeof body.id === "string" ? body.id : "",
    label: typeof body.label === "string" ? body.label : "",
    description: typeof body.description === "string" ? body.description : "",
    aliases: body.aliases,
    active: body.active !== false,
  });
  if ("error" in result) {
    const status =
      result.error === "invalid id" ||
      result.error === "invalid label" ||
      result.error === "builtin id"
        ? 400
        : 500;
    res.status(status).json(result);
    return;
  }
  const who = moderatorUsernameFromRequest(req) || "moderator";
  recordModerationAudit({
    username: who,
    action: "catalog-topic-save",
    detail: typeof body.id === "string" ? body.id.trim().toLowerCase() : "",
    label: typeof body.label === "string" ? body.label : undefined,
  });
  res.set("Cache-Control", "private, no-store");
  res.json(result);
});

// ---- PUT /api/admin/catalog/topics/:id/active -----------------------------
router.put("/admin/catalog/topics/:id/active", async (req, res) => {
  if (await rejectIfNotModerator(req, res)) return;
  const active = (req.body as { active?: unknown })?.active !== false;
  const result = await setCatalogTopicActive(req.params.id ?? "", active);
  if ("error" in result) {
    res.status(result.error === "not found" ? 404 : 400).json(result);
    return;
  }
  const who = moderatorUsernameFromRequest(req) || "moderator";
  recordModerationAudit({
    username: who,
    action: active ? "catalog-topic-save" : "catalog-topic-deactivate",
    detail: String(req.params.id ?? ""),
  });
  res.set("Cache-Control", "private, no-store");
  res.json(result);
});

// ---- PUT /api/admin/catalog/feelings --------------------------------------
router.put("/admin/catalog/feelings", async (req, res) => {
  if (await rejectIfNotModerator(req, res)) return;
  const body = (req.body ?? {}) as Record<string, unknown>;
  const result = await upsertCatalogFeeling({
    id: typeof body.id === "string" ? body.id : "",
    label: typeof body.label === "string" ? body.label : "",
    aliases: body.aliases,
    musicKey:
      typeof body.musicKey === "string"
        ? body.musicKey
        : typeof body.music_key === "string"
          ? body.music_key
          : undefined,
    sortOrder:
      typeof body.sortOrder === "number"
        ? body.sortOrder
        : typeof body.sort_order === "number"
          ? body.sort_order
          : undefined,
    active: body.active !== false,
  });
  if ("error" in result) {
    const status =
      result.error === "invalid id" || result.error === "invalid label"
        ? 400
        : 500;
    res.status(status).json(result);
    return;
  }
  const who = moderatorUsernameFromRequest(req) || "moderator";
  recordModerationAudit({
    username: who,
    action: "catalog-feeling-save",
    detail: typeof body.id === "string" ? body.id.trim().toLowerCase() : "",
    label: typeof body.label === "string" ? body.label : undefined,
  });
  const preset = await getPresetCatalogAdmin();
  res.set("Cache-Control", "private, no-store");
  res.json({ ...preset, feelings: result });
});

// ---- PUT /api/admin/catalog/feelings/:id/active ---------------------------
router.put("/admin/catalog/feelings/:id/active", async (req, res) => {
  if (await rejectIfNotModerator(req, res)) return;
  const active = (req.body as { active?: unknown })?.active !== false;
  const result = await setCatalogFeelingActive(req.params.id ?? "", active);
  if ("error" in result) {
    res.status(result.error === "not found" ? 404 : 400).json(result);
    return;
  }
  const who = moderatorUsernameFromRequest(req) || "moderator";
  recordModerationAudit({
    username: who,
    action: active ? "catalog-feeling-save" : "catalog-feeling-deactivate",
    detail: String(req.params.id ?? ""),
  });
  const preset = await getPresetCatalogAdmin();
  res.set("Cache-Control", "private, no-store");
  res.json({ ...preset, feelings: result });
});

// ---- PUT /api/admin/catalog/emotions (legacy extras) ----------------------
router.put("/admin/catalog/emotions", async (req, res) => {
  if (await rejectIfNotModerator(req, res)) return;
  const body = (req.body ?? {}) as Record<string, unknown>;
  const result = await upsertCatalogEmotion({
    id: typeof body.id === "string" ? body.id : "",
    label: typeof body.label === "string" ? body.label : "",
    description: typeof body.description === "string" ? body.description : "",
    aliases: body.aliases,
    related: body.related,
    active: body.active !== false,
  });
  if ("error" in result) {
    const status =
      result.error === "invalid id" ||
      result.error === "invalid label" ||
      result.error === "builtin id"
        ? 400
        : 500;
    res.status(status).json(result);
    return;
  }
  const who = moderatorUsernameFromRequest(req) || "moderator";
  recordModerationAudit({
    username: who,
    action: "catalog-emotion-save",
    detail: typeof body.id === "string" ? body.id.trim().toLowerCase() : "",
    label: typeof body.label === "string" ? body.label : undefined,
  });
  res.set("Cache-Control", "private, no-store");
  res.json(result);
});

// ---- PUT /api/admin/catalog/emotions/:id/active ---------------------------
router.put("/admin/catalog/emotions/:id/active", async (req, res) => {
  if (await rejectIfNotModerator(req, res)) return;
  const active = (req.body as { active?: unknown })?.active !== false;
  const result = await setCatalogEmotionActive(req.params.id ?? "", active);
  if ("error" in result) {
    res.status(result.error === "not found" ? 404 : 400).json(result);
    return;
  }
  const who = moderatorUsernameFromRequest(req) || "moderator";
  recordModerationAudit({
    username: who,
    action: active ? "catalog-emotion-save" : "catalog-emotion-deactivate",
    detail: String(req.params.id ?? ""),
  });
  res.set("Cache-Control", "private, no-store");
  res.json(result);
});

// ---- POST /api/admin/photo-echo-tags ---------------------------------------
// Batched Ripple / Wave tags for moderator thumbnails (one query).
router.post("/admin/photo-echo-tags", async (req, res) => {
  if (await rejectIfNotModerator(req, res)) return;
  const body = (req.body ?? {}) as { photoIds?: unknown };
  const photoIds = Array.isArray(body.photoIds)
    ? body.photoIds.map((id) => String(id))
    : [];
  try {
    const tags = await batchPhotoEchoTags(photoIds);
    res.set("Cache-Control", "private, no-store");
    res.json({ tags, fetchedAt: new Date().toISOString() });
  } catch (err) {
    req.log.error({ err }, "admin photo-echo-tags failed");
    res.status(500).json({ error: "photo echo tags failed" });
  }
});

// ---- POST /api/admin/photo-echo-matches ------------------------------------
// Batched Ripple / Wave pairs per photo (partner id + time for moderator UI).
router.post("/admin/photo-echo-matches", async (req, res) => {
  if (await rejectIfNotModerator(req, res)) return;
  const body = (req.body ?? {}) as { photoIds?: unknown };
  const photoIds = Array.isArray(body.photoIds)
    ? body.photoIds.map((id) => String(id))
    : [];
  try {
    const matches = await batchPhotoEchoMatches(photoIds);
    res.set("Cache-Control", "private, no-store");
    res.json({ matches, fetchedAt: new Date().toISOString() });
  } catch (err) {
    req.log.error({ err }, "admin photo-echo-matches failed");
    res.status(500).json({ error: "photo echo matches failed" });
  }
});

// ---- GET /api/admin/photos/:id/thumb ---------------------------------------
// 480px deck preview bytes (same source as reported-photos thumb).
router.get("/admin/photos/:id/thumb", async (req, res) => {
  if (await rejectIfNotModerator(req, res)) return;
  try {
    const thumb = await loadReportedPhotoThumb(req.params.id ?? "");
    if (!thumb) {
      res.status(404).json({ error: "thumb not found" });
      return;
    }
    res.set("Cache-Control", "private, no-store");
    res.type(thumb.mime);
    res.send(thumb.buf);
  } catch (err) {
    req.log.error({ err }, "admin photo thumb failed");
    res.status(500).json({ error: "thumb failed" });
  }
});

// ---- GET /api/admin/reported-photos ---------------------------------------
// Photos with ≥1 distinct report. Moderators only. No reporter identities.
router.get("/admin/reported-photos", async (req, res) => {
  if (await rejectIfNotModerator(req, res)) return;
  try {
    const photos = await listReportedPhotos(80);
    res.set("Cache-Control", "private, no-store");
    res.json({
      photos,
      hideThreshold: REPORT_HIDE_THRESHOLD,
      fetchedAt: new Date().toISOString(),
    });
  } catch (err) {
    req.log.error({ err }, "admin reported-photos list failed");
    res.status(500).json({ error: "reported photos failed" });
  }
});

// ---- GET /api/admin/reported-photos/:id/thumb -----------------------------
// Thumbnail for the review queue (ignores report-count hide).
router.get("/admin/reported-photos/:id/thumb", async (req, res) => {
  if (await rejectIfNotModerator(req, res)) return;
  try {
    const thumb = await loadReportedPhotoThumb(req.params.id ?? "");
    if (!thumb) {
      res.status(404).json({ error: "thumb not found" });
      return;
    }
    res.set("Cache-Control", "private, no-store");
    res.type(thumb.mime);
    res.send(thumb.buf);
  } catch (err) {
    req.log.error({ err }, "admin reported-photos thumb failed");
    res.status(500).json({ error: "thumb failed" });
  }
});

// ---- POST /api/admin/reported-photos/:id/keep -----------------------------
// Clear reports + report_count → restore to candidate pool.
router.post("/admin/reported-photos/:id/keep", async (req, res) => {
  if (await rejectIfNotModerator(req, res)) return;
  try {
    const result = await keepReportedPhoto(req.params.id ?? "");
    if (!result.ok) {
      res.status(result.error === "photo not found" ? 404 : 400).json(result);
      return;
    }
    const who = moderatorUsernameFromRequest(req) || "moderator";
    recordModerationAudit({
      username: who,
      action: "report-keep",
      label: result.photoId,
      detail: "cleared reports",
    });
    res.set("Cache-Control", "private, no-store");
    res.json(result);
  } catch (err) {
    req.log.error({ err }, "admin reported-photos keep failed");
    res.status(500).json({ error: "keep failed" });
  }
});

// ---- POST /api/admin/reported-photos/:id/remove ---------------------------
// Permanent take-down (status=removed).
router.post("/admin/reported-photos/:id/remove", async (req, res) => {
  if (await rejectIfNotModerator(req, res)) return;
  try {
    const result = await removeReportedPhoto(req.params.id ?? "");
    if (!result.ok) {
      res.status(result.error === "photo not found" ? 404 : 400).json(result);
      return;
    }
    const who = moderatorUsernameFromRequest(req) || "moderator";
    recordModerationAudit({
      username: who,
      action: "report-remove",
      label: result.photoId,
      detail: "status=removed",
    });
    res.set("Cache-Control", "private, no-store");
    res.json(result);
  } catch (err) {
    req.log.error({ err }, "admin reported-photos remove failed");
    res.status(500).json({ error: "remove failed" });
  }
});

export default router;
