/**
 * Moderator-managed extra Topics and Feelings.
 * Public clients merge active rows with built-in data/topics.ts + emotions.ts.
 * No seed data — Chris adds entries from the dashboard.
 */
import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import { logger } from "./logger";
import { isKnownTopicId, TOPIC_CATALOG } from "../data/topicCatalog";
import { ALLOWED_EMOTIONS } from "./allowedEmotions";
import {
  peekActiveExtraEmotionIds,
  peekActiveExtraTopicIds,
  setActiveExtraEmotions,
  setActiveExtraTopics,
} from "./presetCatalogActive";

const CACHE_MS = 20_000;

export type CatalogTopicPublic = {
  id: string;
  label: string;
  description: string;
  aliases: string[];
};

export type CatalogEmotionPublic = {
  id: string;
  label: string;
  description: string;
  aliases: string[];
  related: string[];
};

export type PresetCatalogPublic = {
  topics: CatalogTopicPublic[];
  emotions: CatalogEmotionPublic[];
};

export type CatalogTopicAdmin = CatalogTopicPublic & {
  active: boolean;
  updatedAt: string | null;
};

export type CatalogEmotionAdmin = CatalogEmotionPublic & {
  active: boolean;
  updatedAt: string | null;
};

export type PresetCatalogAdmin = {
  topics: CatalogTopicAdmin[];
  emotions: CatalogEmotionAdmin[];
  builtinTopicIds: string[];
  builtinEmotionIds: string[];
};

let publicCache: { at: number; body: PresetCatalogPublic } | null = null;

const ID_RE = /^[a-z][a-z0-9]{1,63}$/;

export function clearPresetCatalogCache(): void {
  publicCache = null;
}

export { peekActiveExtraEmotionIds, peekActiveExtraTopicIds };

export function isValidCatalogId(id: string): boolean {
  return ID_RE.test(id);
}

function asStringArray(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (typeof item !== "string") continue;
    const t = item.trim().toLowerCase();
    if (!t || seen.has(t)) continue;
    seen.add(t);
    out.push(t);
  }
  return out;
}

function iso(raw: unknown): string | null {
  if (raw instanceof Date) return raw.toISOString();
  if (typeof raw === "string") return raw;
  return null;
}

function publishActiveSets(body: PresetCatalogPublic): void {
  setActiveExtraTopics(body.topics.map((t) => t.id));
  setActiveExtraEmotions(body.emotions.map((e) => e.id));
}

async function readPublicRows(): Promise<PresetCatalogPublic> {
  try {
    const [topicRows, emotionRows] = await Promise.all([
      db.execute(sql`
        SELECT id, label, description, aliases
        FROM catalog_topics
        WHERE active = true
        ORDER BY label ASC, id ASC
      `),
      db.execute(sql`
        SELECT id, label, description, aliases, related
        FROM catalog_emotions
        WHERE active = true
        ORDER BY label ASC, id ASC
      `),
    ]);
    const topics: CatalogTopicPublic[] = [];
    for (const row of topicRows.rows as Record<string, unknown>[]) {
      const id = typeof row.id === "string" ? row.id.trim().toLowerCase() : "";
      if (!isValidCatalogId(id) || isKnownTopicId(id)) continue;
      const label = typeof row.label === "string" ? row.label.trim() : "";
      if (!label) continue;
      topics.push({
        id,
        label,
        description:
          typeof row.description === "string" ? row.description.trim() : "",
        aliases: asStringArray(row.aliases),
      });
    }
    const emotions: CatalogEmotionPublic[] = [];
    for (const row of emotionRows.rows as Record<string, unknown>[]) {
      const id = typeof row.id === "string" ? row.id.trim().toLowerCase() : "";
      if (!isValidCatalogId(id) || ALLOWED_EMOTIONS.has(id)) continue;
      const label = typeof row.label === "string" ? row.label.trim() : "";
      if (!label) continue;
      emotions.push({
        id,
        label,
        description:
          typeof row.description === "string" ? row.description.trim() : "",
        aliases: asStringArray(row.aliases),
        related: asStringArray(row.related),
      });
    }
    return { topics, emotions };
  } catch (err) {
    logger.warn({ err }, "preset catalog read failed");
    return { topics: [], emotions: [] };
  }
}

/** Cached public catalog for GET /api/config/catalog. */
export async function getPresetCatalogPublic(
  options?: { bypassCache?: boolean },
): Promise<PresetCatalogPublic> {
  const now = Date.now();
  if (!options?.bypassCache && publicCache && now - publicCache.at < CACHE_MS) {
    return publicCache.body;
  }
  const body = await readPublicRows();
  publicCache = { at: now, body };
  publishActiveSets(body);
  return body;
}

/** Refresh active-id sets (boot + after admin writes). */
export async function refreshPresetCatalogActiveIds(): Promise<void> {
  const body = await getPresetCatalogPublic({ bypassCache: true });
  publishActiveSets(body);
}

export async function getPresetCatalogAdmin(): Promise<PresetCatalogAdmin> {
  try {
    const [topicRows, emotionRows] = await Promise.all([
      db.execute(sql`
        SELECT id, label, description, aliases, active, updated_at
        FROM catalog_topics
        ORDER BY active DESC, label ASC, id ASC
      `),
      db.execute(sql`
        SELECT id, label, description, aliases, related, active, updated_at
        FROM catalog_emotions
        ORDER BY active DESC, label ASC, id ASC
      `),
    ]);
    const topics: CatalogTopicAdmin[] = (
      topicRows.rows as Record<string, unknown>[]
    ).map((row) => ({
      id: String(row.id ?? ""),
      label: String(row.label ?? ""),
      description: typeof row.description === "string" ? row.description : "",
      aliases: asStringArray(row.aliases),
      active: row.active !== false,
      updatedAt: iso(row.updated_at),
    }));
    const emotions: CatalogEmotionAdmin[] = (
      emotionRows.rows as Record<string, unknown>[]
    ).map((row) => ({
      id: String(row.id ?? ""),
      label: String(row.label ?? ""),
      description: typeof row.description === "string" ? row.description : "",
      aliases: asStringArray(row.aliases),
      related: asStringArray(row.related),
      active: row.active !== false,
      updatedAt: iso(row.updated_at),
    }));
    // Keep public cache warm with active-only view.
    await getPresetCatalogPublic({ bypassCache: true });
    return {
      topics,
      emotions,
      builtinTopicIds: TOPIC_CATALOG.map((t) => t.id),
      builtinEmotionIds: [...ALLOWED_EMOTIONS].sort(),
    };
  } catch (err) {
    logger.warn({ err }, "preset catalog admin read failed");
    return {
      topics: [],
      emotions: [],
      builtinTopicIds: TOPIC_CATALOG.map((t) => t.id),
      builtinEmotionIds: [...ALLOWED_EMOTIONS].sort(),
    };
  }
}

export type UpsertTopicInput = {
  id: string;
  label: string;
  description?: string;
  aliases?: unknown;
  active?: boolean;
};

export type UpsertEmotionInput = {
  id: string;
  label: string;
  description?: string;
  aliases?: unknown;
  related?: unknown;
  active?: boolean;
};

export async function upsertCatalogTopic(
  input: UpsertTopicInput,
): Promise<PresetCatalogAdmin | { error: string }> {
  const id = input.id.trim().toLowerCase();
  if (!isValidCatalogId(id)) return { error: "invalid id" };
  if (isKnownTopicId(id)) return { error: "builtin id" };
  const label = input.label.trim();
  if (!label || label.length > 80) return { error: "invalid label" };
  const description = (input.description ?? "").trim().slice(0, 240);
  const aliases = asStringArray(input.aliases);
  const active = input.active !== false;
  try {
    await db.execute(sql`
      INSERT INTO catalog_topics (id, label, description, aliases, active, updated_at, created_at)
      VALUES (
        ${id},
        ${label},
        ${description},
        ${JSON.stringify(aliases)}::jsonb,
        ${active},
        now(),
        now()
      )
      ON CONFLICT (id) DO UPDATE SET
        label = EXCLUDED.label,
        description = EXCLUDED.description,
        aliases = EXCLUDED.aliases,
        active = EXCLUDED.active,
        updated_at = now()
    `);
    clearPresetCatalogCache();
    return getPresetCatalogAdmin();
  } catch (err) {
    logger.warn({ err, id }, "catalog topic upsert failed");
    return { error: "save failed" };
  }
}

export async function upsertCatalogEmotion(
  input: UpsertEmotionInput,
): Promise<PresetCatalogAdmin | { error: string }> {
  const id = input.id.trim().toLowerCase();
  if (!isValidCatalogId(id)) return { error: "invalid id" };
  if (ALLOWED_EMOTIONS.has(id)) return { error: "builtin id" };
  const label = input.label.trim();
  if (!label || label.length > 80) return { error: "invalid label" };
  const description = (input.description ?? "").trim().slice(0, 240);
  const aliases = asStringArray(input.aliases);
  const related = asStringArray(input.related);
  const active = input.active !== false;
  try {
    await db.execute(sql`
      INSERT INTO catalog_emotions (id, label, description, aliases, related, active, updated_at, created_at)
      VALUES (
        ${id},
        ${label},
        ${description},
        ${JSON.stringify(aliases)}::jsonb,
        ${JSON.stringify(related)}::jsonb,
        ${active},
        now(),
        now()
      )
      ON CONFLICT (id) DO UPDATE SET
        label = EXCLUDED.label,
        description = EXCLUDED.description,
        aliases = EXCLUDED.aliases,
        related = EXCLUDED.related,
        active = EXCLUDED.active,
        updated_at = now()
    `);
    clearPresetCatalogCache();
    return getPresetCatalogAdmin();
  } catch (err) {
    logger.warn({ err, id }, "catalog emotion upsert failed");
    return { error: "save failed" };
  }
}

export async function setCatalogTopicActive(
  idRaw: string,
  active: boolean,
): Promise<PresetCatalogAdmin | { error: string }> {
  const id = idRaw.trim().toLowerCase();
  if (!isValidCatalogId(id)) return { error: "invalid id" };
  try {
    const result = await db.execute(sql`
      UPDATE catalog_topics
      SET active = ${active}, updated_at = now()
      WHERE id = ${id}
    `);
    if ((result.rowCount ?? 0) < 1) return { error: "not found" };
    clearPresetCatalogCache();
    return getPresetCatalogAdmin();
  } catch (err) {
    logger.warn({ err, id }, "catalog topic active failed");
    return { error: "save failed" };
  }
}

export async function setCatalogEmotionActive(
  idRaw: string,
  active: boolean,
): Promise<PresetCatalogAdmin | { error: string }> {
  const id = idRaw.trim().toLowerCase();
  if (!isValidCatalogId(id)) return { error: "invalid id" };
  try {
    const result = await db.execute(sql`
      UPDATE catalog_emotions
      SET active = ${active}, updated_at = now()
      WHERE id = ${id}
    `);
    if ((result.rowCount ?? 0) < 1) return { error: "not found" };
    clearPresetCatalogCache();
    return getPresetCatalogAdmin();
  } catch (err) {
    logger.warn({ err, id }, "catalog emotion active failed");
    return { error: "save failed" };
  }
}
