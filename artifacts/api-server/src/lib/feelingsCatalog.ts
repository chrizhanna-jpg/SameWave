/**
 * Full Feelings catalog (catalog_feelings). Public clients merge with built-in
 * artifacts/same-same/data/emotions.ts. Hardcoded seed JSON is the API fallback.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import { logger } from "./logger";
import { isValidCatalogId } from "./presetCatalog";
import { setActiveFeelingIds } from "./feelingsCatalogActive";

const CACHE_MS = 20_000;

export type FeelingCatalogPublic = {
  id: string;
  label: string;
  aliases: string[];
  musicKey: string;
  sortOrder: number;
};

export type FeelingCatalogAdmin = FeelingCatalogPublic & {
  active: boolean;
  updatedAt: string | null;
};

type SeedRow = {
  id: string;
  label: string;
  aliases: string[];
  musicKey: string;
  sortOrder: number;
  active: boolean;
};

const here = path.dirname(fileURLToPath(import.meta.url));
const FALLBACK_SEED: SeedRow[] = JSON.parse(
  readFileSync(path.join(here, "../data/feelingsCatalogSeed.json"), "utf8"),
) as SeedRow[];

let publicCache: { at: number; body: FeelingCatalogPublic[] } | null = null;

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

function rowToPublic(row: Record<string, unknown>): FeelingCatalogPublic | null {
  const id = typeof row.id === "string" ? row.id.trim().toLowerCase() : "";
  if (!isValidCatalogId(id)) return null;
  const label = typeof row.label === "string" ? row.label.trim() : "";
  if (!label) return null;
  const musicKey =
    typeof row.music_key === "string"
      ? row.music_key.trim().toLowerCase()
      : typeof row.musicKey === "string"
        ? row.musicKey.trim().toLowerCase()
        : id;
  const sortOrder =
    typeof row.sort_order === "number"
      ? row.sort_order
      : typeof row.sortOrder === "number"
        ? row.sortOrder
        : 0;
  return {
    id,
    label,
    aliases: asStringArray(row.aliases),
    musicKey: musicKey || id,
    sortOrder,
  };
}

function fallbackPublic(): FeelingCatalogPublic[] {
  return FALLBACK_SEED.filter((r) => r.active !== false)
    .sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id))
    .map((r) => ({
      id: r.id,
      label: r.label,
      aliases: [...r.aliases],
      musicKey: r.musicKey,
      sortOrder: r.sortOrder,
    }));
}

function publishActiveIds(feelings: FeelingCatalogPublic[]): void {
  setActiveFeelingIds(feelings.map((f) => f.id));
}

export function clearFeelingsCatalogCache(): void {
  publicCache = null;
}

async function readActiveFromDb(): Promise<FeelingCatalogPublic[] | null> {
  try {
    const result = await db.execute(sql`
      SELECT id, label, aliases, music_key, sort_order
      FROM catalog_feelings
      WHERE active = true
      ORDER BY sort_order ASC, id ASC
    `);
    const feelings: FeelingCatalogPublic[] = [];
    for (const row of result.rows as Record<string, unknown>[]) {
      const parsed = rowToPublic(row);
      if (parsed) feelings.push(parsed);
    }
    return feelings.length > 0 ? feelings : null;
  } catch (err) {
    logger.warn({ err }, "catalog_feelings read failed");
    return null;
  }
}

/** Cached active feelings for GET /api/config/feelings. */
export async function getFeelingsCatalogPublic(options?: {
  bypassCache?: boolean;
}): Promise<FeelingCatalogPublic[]> {
  const now = Date.now();
  if (!options?.bypassCache && publicCache && now - publicCache.at < CACHE_MS) {
    return publicCache.body;
  }
  const fromDb = await readActiveFromDb();
  const body = fromDb ?? fallbackPublic();
  publicCache = { at: now, body };
  publishActiveIds(body);
  return body;
}

export async function refreshFeelingsCatalogActiveIds(): Promise<void> {
  await getFeelingsCatalogPublic({ bypassCache: true });
}

export async function getFeelingsCatalogAdmin(): Promise<FeelingCatalogAdmin[]> {
  try {
    const result = await db.execute(sql`
      SELECT id, label, aliases, music_key, sort_order, active, updated_at
      FROM catalog_feelings
      ORDER BY active DESC, sort_order ASC, id ASC
    `);
    const rows = result.rows as Record<string, unknown>[];
    if (rows.length === 0) {
      return FALLBACK_SEED.map((r) => ({
        id: r.id,
        label: r.label,
        aliases: [...r.aliases],
        musicKey: r.musicKey,
        sortOrder: r.sortOrder,
        active: true,
        updatedAt: null,
      }));
    }
    const feelings: FeelingCatalogAdmin[] = rows.map((row) => {
      const parsed = rowToPublic(row)!;
      return {
        ...parsed,
        active: row.active !== false,
        updatedAt: iso(row.updated_at),
      };
    });
    await getFeelingsCatalogPublic({ bypassCache: true });
    return feelings;
  } catch (err) {
    logger.warn({ err }, "catalog_feelings admin read failed");
    return FALLBACK_SEED.map((r) => ({
      id: r.id,
      label: r.label,
      aliases: [...r.aliases],
      musicKey: r.musicKey,
      sortOrder: r.sortOrder,
      active: true,
      updatedAt: null,
    }));
  }
}

export type UpsertFeelingInput = {
  id: string;
  label: string;
  aliases?: unknown;
  musicKey?: string;
  sortOrder?: number;
  active?: boolean;
};

export async function upsertCatalogFeeling(
  input: UpsertFeelingInput,
): Promise<FeelingCatalogAdmin[] | { error: string }> {
  const id = input.id.trim().toLowerCase();
  if (!isValidCatalogId(id)) return { error: "invalid id" };
  const label = input.label.trim();
  if (!label || label.length > 80) return { error: "invalid label" };
  const aliases = asStringArray(input.aliases);
  const musicKey = (input.musicKey ?? id).trim().toLowerCase().slice(0, 64) || id;
  const sortOrder =
    typeof input.sortOrder === "number" && Number.isFinite(input.sortOrder)
      ? Math.floor(input.sortOrder)
      : 0;
  const active = input.active !== false;
  try {
    await db.execute(sql`
      INSERT INTO catalog_feelings (id, label, aliases, music_key, sort_order, active, updated_at, created_at)
      VALUES (
        ${id},
        ${label},
        ${JSON.stringify(aliases)}::jsonb,
        ${musicKey},
        ${sortOrder},
        ${active},
        now(),
        now()
      )
      ON CONFLICT (id) DO UPDATE SET
        label = EXCLUDED.label,
        aliases = EXCLUDED.aliases,
        music_key = EXCLUDED.music_key,
        sort_order = EXCLUDED.sort_order,
        active = EXCLUDED.active,
        updated_at = now()
    `);
    clearFeelingsCatalogCache();
    return getFeelingsCatalogAdmin();
  } catch (err) {
    logger.warn({ err, id }, "catalog feeling upsert failed");
    return { error: "save failed" };
  }
}

export async function setCatalogFeelingActive(
  idRaw: string,
  active: boolean,
): Promise<FeelingCatalogAdmin[] | { error: string }> {
  const id = idRaw.trim().toLowerCase();
  if (!isValidCatalogId(id)) return { error: "invalid id" };
  try {
    const result = await db.execute(sql`
      UPDATE catalog_feelings
      SET active = ${active}, updated_at = now()
      WHERE id = ${id}
    `);
    if ((result.rowCount ?? 0) < 1) return { error: "not found" };
    clearFeelingsCatalogCache();
    return getFeelingsCatalogAdmin();
  } catch (err) {
    logger.warn({ err, id }, "catalog feeling active failed");
    return { error: "save failed" };
  }
}

export { peekActiveFeelingIds } from "./feelingsCatalogActive";
export { FALLBACK_SEED as feelingsCatalogFallbackSeed };