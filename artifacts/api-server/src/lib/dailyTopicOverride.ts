/**
 * Moderator Daily topic override — stays until cleared.
 * Resolve: DB singleton → null (clients fall back to UTC rotation).
 */
import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import { logger } from "./logger";
import {
  isKnownTopicId,
  TOPIC_CATALOG,
  topicCatalogLabel,
} from "../data/topicCatalog";
import { peekActiveExtraTopicIds } from "./presetCatalogActive";
import { getPresetCatalogPublic } from "./presetCatalog";

function isAllowedDailyTopicId(id: string): boolean {
  return isKnownTopicId(id) || peekActiveExtraTopicIds().has(id);
}

const CACHE_MS = 20_000;

let cache: { at: number; topicId: string | null; updatedAt: string | null } | null =
  null;

export type DailyTopicOverridePublic = {
  overrideTopicId: string | null;
};

export type DailyTopicOverrideAdmin = DailyTopicOverridePublic & {
  label: string | null;
  updatedAt: string | null;
  topics: readonly { id: string; label: string }[];
};

export function clearDailyTopicOverrideCache(): void {
  cache = null;
}

async function readRow(): Promise<{
  topicId: string | null;
  updatedAt: string | null;
}> {
  try {
    const rows = await db.execute(sql`
      SELECT topic_id, updated_at
      FROM daily_topic_override
      WHERE id = 'default'
      LIMIT 1
    `);
    const row = rows.rows[0] as Record<string, unknown> | undefined;
    if (!row) return { topicId: null, updatedAt: null };
    const raw = row.topic_id;
    const topicId =
      typeof raw === "string" && isAllowedDailyTopicId(raw.trim())
        ? raw.trim()
        : null;
    const updatedAt =
      row.updated_at instanceof Date
        ? row.updated_at.toISOString()
        : typeof row.updated_at === "string"
          ? row.updated_at
          : null;
    return { topicId, updatedAt };
  } catch (err) {
    logger.warn({ err }, "daily_topic_override read failed");
    return { topicId: null, updatedAt: null };
  }
}

/** Cached override id for the public endpoint. */
export async function getDailyTopicOverride(
  options?: { bypassCache?: boolean },
): Promise<DailyTopicOverridePublic> {
  const now = Date.now();
  if (
    !options?.bypassCache &&
    cache &&
    now - cache.at < CACHE_MS
  ) {
    return { overrideTopicId: cache.topicId };
  }
  const row = await readRow();
  cache = { at: now, topicId: row.topicId, updatedAt: row.updatedAt };
  return { overrideTopicId: row.topicId };
}

export async function getDailyTopicOverrideAdmin(): Promise<DailyTopicOverrideAdmin> {
  const row = await readRow();
  cache = { at: Date.now(), topicId: row.topicId, updatedAt: row.updatedAt };
  const extras = await getPresetCatalogPublic({ bypassCache: true });
  const topics = [
    ...TOPIC_CATALOG.map((t) => ({ id: t.id, label: t.label })),
    ...extras.topics.map((t) => ({ id: t.id, label: t.label })),
  ];
  const extraLabel = extras.topics.find((t) => t.id === row.topicId)?.label ?? null;
  return {
    overrideTopicId: row.topicId,
    label: topicCatalogLabel(row.topicId) ?? extraLabel,
    updatedAt: row.updatedAt,
    topics,
  };
}

export async function setDailyTopicOverride(
  topicId: string,
): Promise<DailyTopicOverrideAdmin | { error: string }> {
  const id = topicId.trim();
  if (!isAllowedDailyTopicId(id)) {
    return { error: "unknown topic id" };
  }
  try {
    await db.execute(sql`
      INSERT INTO daily_topic_override (id, topic_id, updated_at)
      VALUES ('default', ${id}, now())
      ON CONFLICT (id) DO UPDATE SET
        topic_id = EXCLUDED.topic_id,
        updated_at = now()
    `);
    clearDailyTopicOverrideCache();
    return getDailyTopicOverrideAdmin();
  } catch (err) {
    logger.warn({ err, id }, "daily_topic_override save failed");
    return { error: "save failed" };
  }
}

export async function clearDailyTopicOverride(): Promise<DailyTopicOverrideAdmin | { error: string }> {
  try {
    await db.execute(sql`
      INSERT INTO daily_topic_override (id, topic_id, updated_at)
      VALUES ('default', NULL, now())
      ON CONFLICT (id) DO UPDATE SET
        topic_id = NULL,
        updated_at = now()
    `);
    clearDailyTopicOverrideCache();
    return getDailyTopicOverrideAdmin();
  } catch (err) {
    logger.warn({ err }, "daily_topic_override clear failed");
    return { error: "clear failed" };
  }
}
