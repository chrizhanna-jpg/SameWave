/**
 * Moderator Android latest-version override — stays until cleared.
 * Resolve: DB singleton (when version_code set) → env/file fallback.
 */
import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import { logger } from "./logger";
import {
  resolveAndroidLatest,
  type ResolvedAndroidLatest,
} from "../androidLatest";

const CACHE_MS = 20_000;

export type AndroidLatestOverrideRow = {
  versionCode: number | null;
  versionName: string | null;
  updateMessage: string | null;
  updatedAt: string | null;
};

export type AndroidLatestOverrideAdmin = AndroidLatestOverrideRow & {
  /** Effective public payload after merge with env/file. */
  effective: ResolvedAndroidLatest;
};

let cache: { at: number; row: AndroidLatestOverrideRow } | null = null;

export function clearAndroidLatestOverrideCache(): void {
  cache = null;
}

function parsePositiveInt(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) {
    return Math.round(value);
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return null;
    const n = Number(trimmed);
    if (Number.isFinite(n) && n > 0) return Math.round(n);
  }
  return null;
}

async function readRow(): Promise<AndroidLatestOverrideRow> {
  try {
    const rows = await db.execute(sql`
      SELECT version_code, version_name, update_message, updated_at
      FROM android_latest
      WHERE id = 'default'
      LIMIT 1
    `);
    const row = rows.rows[0] as Record<string, unknown> | undefined;
    if (!row) {
      return {
        versionCode: null,
        versionName: null,
        updateMessage: null,
        updatedAt: null,
      };
    }
    const versionCode = parsePositiveInt(row.version_code);
    const versionName =
      typeof row.version_name === "string" && row.version_name.trim()
        ? row.version_name.trim()
        : null;
    const updateMessage =
      typeof row.update_message === "string" && row.update_message.trim()
        ? row.update_message.trim()
        : null;
    const updatedAt =
      row.updated_at instanceof Date
        ? row.updated_at.toISOString()
        : typeof row.updated_at === "string"
          ? row.updated_at
          : null;
    return { versionCode, versionName, updateMessage, updatedAt };
  } catch (err) {
    logger.warn({ err }, "android_latest read failed");
    return {
      versionCode: null,
      versionName: null,
      updateMessage: null,
      updatedAt: null,
    };
  }
}

async function cachedRow(options?: {
  bypassCache?: boolean;
}): Promise<AndroidLatestOverrideRow> {
  const now = Date.now();
  if (!options?.bypassCache && cache && now - cache.at < CACHE_MS) {
    return cache.row;
  }
  const row = await readRow();
  cache = { at: now, row };
  return row;
}

/** Merge DB override (when set) over env/file resolve. */
export function mergeAndroidLatest(
  base: ResolvedAndroidLatest,
  override: AndroidLatestOverrideRow,
): ResolvedAndroidLatest {
  if (override.versionCode == null) return base;
  return {
    latestVersionCode: override.versionCode,
    latestVersionName: override.versionName ?? base.latestVersionName,
    ...(override.updateMessage
      ? { updateMessage: override.updateMessage }
      : base.updateMessage
        ? { updateMessage: base.updateMessage }
        : {}),
  };
}

/** Public resolve for app-config — DB wins when version_code is set. */
export async function resolveAndroidLatestWithOverride(options?: {
  bypassCache?: boolean;
}): Promise<ResolvedAndroidLatest> {
  const base = resolveAndroidLatest();
  const override = await cachedRow(options);
  return mergeAndroidLatest(base, override);
}

export async function getAndroidLatestOverrideAdmin(): Promise<AndroidLatestOverrideAdmin> {
  const row = await cachedRow({ bypassCache: true });
  const effective = mergeAndroidLatest(resolveAndroidLatest(), row);
  return { ...row, effective };
}

export async function setAndroidLatestOverride(input: {
  versionCode: unknown;
  versionName?: unknown;
  updateMessage?: unknown;
}): Promise<AndroidLatestOverrideAdmin | { error: string }> {
  const versionCode = parsePositiveInt(input.versionCode);
  if (versionCode == null) {
    return { error: "versionCode must be a positive integer" };
  }
  const versionName =
    typeof input.versionName === "string" && input.versionName.trim()
      ? input.versionName.trim().slice(0, 32)
      : null;
  const updateMessage =
    typeof input.updateMessage === "string" && input.updateMessage.trim()
      ? input.updateMessage.trim().slice(0, 500)
      : null;
  try {
    await db.execute(sql`
      INSERT INTO android_latest (id, version_code, version_name, update_message, updated_at)
      VALUES ('default', ${versionCode}, ${versionName}, ${updateMessage}, now())
      ON CONFLICT (id) DO UPDATE SET
        version_code = EXCLUDED.version_code,
        version_name = EXCLUDED.version_name,
        update_message = EXCLUDED.update_message,
        updated_at = now()
    `);
    clearAndroidLatestOverrideCache();
    return getAndroidLatestOverrideAdmin();
  } catch (err) {
    logger.error({ err }, "android_latest set failed");
    return { error: "failed to save android latest" };
  }
}

export async function clearAndroidLatestOverride(): Promise<
  AndroidLatestOverrideAdmin | { error: string }
> {
  try {
    await db.execute(sql`
      INSERT INTO android_latest (id, version_code, version_name, update_message, updated_at)
      VALUES ('default', NULL, NULL, NULL, now())
      ON CONFLICT (id) DO UPDATE SET
        version_code = NULL,
        version_name = NULL,
        update_message = NULL,
        updated_at = now()
    `);
    clearAndroidLatestOverrideCache();
    return getAndroidLatestOverrideAdmin();
  } catch (err) {
    logger.error({ err }, "android_latest clear failed");
    return { error: "failed to clear android latest" };
  }
}
