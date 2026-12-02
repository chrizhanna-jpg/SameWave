/**
 * Match ranking config for GET /api/config/matching (build 57 shape).
 * Resolve order: DB settings row → env vars → defaults.
 */
import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import { logger } from "./logger";

export type MatchingWeights = {
  emotion: number;
  topic: number;
  sameDayTopic: number;
  relatedEmotionFactor: number;
};

export type MatchingConfig = {
  showAll: boolean;
  weights: MatchingWeights;
};

export type MatchingConfigSource = "db" | "env" | "defaults";

export type MatchingConfigResolved = MatchingConfig & {
  source: MatchingConfigSource;
  updatedAt?: string | null;
};

export const DEFAULT_MATCHING_CONFIG: MatchingConfig = {
  showAll: true,
  weights: {
    emotion: 70,
    topic: 45,
    sameDayTopic: 220,
    relatedEmotionFactor: 0.45,
  },
};

const CACHE_MS = 20_000;

let cache: { at: number; value: MatchingConfigResolved } | null = null;

export function clampNumber(
  raw: unknown,
  fallback: number,
  min: number,
  max: number,
): number {
  const n =
    typeof raw === "number"
      ? raw
      : typeof raw === "string" && raw.trim() !== ""
        ? Number(raw)
        : NaN;
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

export function parseShowAll(raw: unknown, fallback: boolean): boolean {
  if (typeof raw === "boolean") return raw;
  if (typeof raw === "number" && Number.isFinite(raw)) return raw !== 0;
  if (typeof raw !== "string") return fallback;
  const v = raw.trim().toLowerCase();
  if (v === "") return fallback;
  if (v === "1" || v === "true" || v === "yes" || v === "on") return true;
  if (v === "0" || v === "false" || v === "no" || v === "off") return false;
  return fallback;
}

function clampConfig(partial: {
  showAll?: unknown;
  weights?: Partial<MatchingWeights> | Record<string, unknown> | null;
}): MatchingConfig {
  const defaults = DEFAULT_MATCHING_CONFIG;
  const w = (partial.weights ?? {}) as Record<string, unknown>;
  return {
    showAll: parseShowAll(partial.showAll, defaults.showAll),
    weights: {
      emotion: clampNumber(w.emotion, defaults.weights.emotion, 0, 1000),
      topic: clampNumber(w.topic, defaults.weights.topic, 0, 1000),
      sameDayTopic: clampNumber(
        w.sameDayTopic,
        defaults.weights.sameDayTopic,
        0,
        5000,
      ),
      relatedEmotionFactor: clampNumber(
        w.relatedEmotionFactor,
        defaults.weights.relatedEmotionFactor,
        0,
        1,
      ),
    },
  };
}

/**
 * Validate dashboard / API write body. Returns clamped config or an error string.
 */
export function validateMatchingConfigInput(raw: unknown):
  | { ok: true; config: MatchingConfig }
  | { ok: false; error: string } {
  if (!raw || typeof raw !== "object") {
    return { ok: false, error: "body must be an object" };
  }
  const body = raw as { showAll?: unknown; weights?: unknown };
  if (body.weights != null && typeof body.weights !== "object") {
    return { ok: false, error: "weights must be an object" };
  }
  const config = clampConfig({
    showAll: body.showAll,
    weights: body.weights as Record<string, unknown> | null,
  });
  // Reject completely non-numeric weight fields when present (clamp already
  // falls back — surface clear errors for empty strings from the form).
  const w = (body.weights ?? {}) as Record<string, unknown>;
  for (const key of [
    "emotion",
    "topic",
    "sameDayTopic",
    "relatedEmotionFactor",
  ] as const) {
    if (key in w && w[key] !== undefined && w[key] !== null && w[key] !== "") {
      const n = typeof w[key] === "number" ? w[key] : Number(w[key]);
      if (!Number.isFinite(n as number)) {
        return { ok: false, error: `weights.${key} must be a number` };
      }
    }
  }
  return { ok: true, config };
}

/**
 * Env-only resolve (sync). Used as the middle layer of the fallback chain
 * and by unit tests.
 */
export function resolveMatchingConfig(
  env: NodeJS.ProcessEnv = process.env,
): MatchingConfig {
  const defaults = DEFAULT_MATCHING_CONFIG;
  return {
    showAll: parseShowAll(env.MATCHING_SHOW_ALL, defaults.showAll),
    weights: {
      emotion: clampNumber(
        env.MATCHING_WEIGHT_EMOTION,
        defaults.weights.emotion,
        0,
        1000,
      ),
      topic: clampNumber(
        env.MATCHING_WEIGHT_TOPIC,
        defaults.weights.topic,
        0,
        1000,
      ),
      sameDayTopic: clampNumber(
        env.MATCHING_WEIGHT_SAME_DAY_TOPIC,
        defaults.weights.sameDayTopic,
        0,
        5000,
      ),
      relatedEmotionFactor: clampNumber(
        env.MATCHING_RELATED_EMOTION_FACTOR,
        defaults.weights.relatedEmotionFactor,
        0,
        1,
      ),
    },
  };
}

function envHasOverride(env: NodeJS.ProcessEnv): boolean {
  return Boolean(
    env.MATCHING_SHOW_ALL?.trim() ||
      env.MATCHING_WEIGHT_EMOTION?.trim() ||
      env.MATCHING_WEIGHT_TOPIC?.trim() ||
      env.MATCHING_WEIGHT_SAME_DAY_TOPIC?.trim() ||
      env.MATCHING_RELATED_EMOTION_FACTOR?.trim(),
  );
}

async function readMatchingSettingsRow(): Promise<{
  config: MatchingConfig;
  updatedAt: string | null;
} | null> {
  try {
    const rows = await db.execute(sql`
      SELECT
        show_all,
        weight_emotion,
        weight_topic,
        weight_same_day_topic,
        related_emotion_factor,
        updated_at
      FROM matching_settings
      WHERE id = 'default'
      LIMIT 1
    `);
    const row = rows.rows[0] as Record<string, unknown> | undefined;
    if (!row) return null;
    return {
      config: clampConfig({
        showAll: row.show_all,
        weights: {
          emotion: row.weight_emotion,
          topic: row.weight_topic,
          sameDayTopic: row.weight_same_day_topic,
          relatedEmotionFactor: row.related_emotion_factor,
        },
      }),
      updatedAt:
        row.updated_at instanceof Date
          ? row.updated_at.toISOString()
          : typeof row.updated_at === "string"
            ? row.updated_at
            : null,
    };
  } catch (err) {
    // Table missing / DB down — fall through to env.
    logger.warn({ err }, "matching_settings read failed; using env/defaults");
    return null;
  }
}

/**
 * Public resolve for GET /api/config/matching (build 57 response fields only
 * when serialized without source). DB → env → defaults. Cached ~20s.
 */
export async function getMatchingConfig(
  env: NodeJS.ProcessEnv = process.env,
  opts: { bypassCache?: boolean } = {},
): Promise<MatchingConfigResolved> {
  if (!opts.bypassCache && cache && Date.now() - cache.at < CACHE_MS) {
    return cache.value;
  }
  const fromDb = await readMatchingSettingsRow();
  let resolved: MatchingConfigResolved;
  if (fromDb) {
    resolved = {
      ...fromDb.config,
      source: "db",
      updatedAt: fromDb.updatedAt,
    };
  } else {
    const fromEnv = resolveMatchingConfig(env);
    resolved = {
      ...fromEnv,
      source: envHasOverride(env) ? "env" : "defaults",
      updatedAt: null,
    };
  }
  cache = { at: Date.now(), value: resolved };
  return resolved;
}

/** Public JSON body for build 57 — exact shape, no extra fields. */
export function matchingConfigPublicBody(config: MatchingConfig): MatchingConfig {
  return {
    showAll: config.showAll,
    weights: {
      emotion: config.weights.emotion,
      topic: config.weights.topic,
      sameDayTopic: config.weights.sameDayTopic,
      relatedEmotionFactor: config.weights.relatedEmotionFactor,
    },
  };
}

export function invalidateMatchingConfigCache(): void {
  cache = null;
}

export async function saveMatchingSettings(
  config: MatchingConfig,
): Promise<MatchingConfigResolved> {
  const clamped = clampConfig(config);
  await db.execute(sql`
    INSERT INTO matching_settings (
      id, show_all, weight_emotion, weight_topic,
      weight_same_day_topic, related_emotion_factor, updated_at
    ) VALUES (
      'default',
      ${clamped.showAll},
      ${clamped.weights.emotion},
      ${clamped.weights.topic},
      ${clamped.weights.sameDayTopic},
      ${clamped.weights.relatedEmotionFactor},
      now()
    )
    ON CONFLICT (id) DO UPDATE SET
      show_all = EXCLUDED.show_all,
      weight_emotion = EXCLUDED.weight_emotion,
      weight_topic = EXCLUDED.weight_topic,
      weight_same_day_topic = EXCLUDED.weight_same_day_topic,
      related_emotion_factor = EXCLUDED.related_emotion_factor,
      updated_at = now()
  `);
  invalidateMatchingConfigCache();
  return getMatchingConfig(process.env, { bypassCache: true });
}

/** Delete DB row so env/defaults apply again. */
export async function resetMatchingSettings(): Promise<MatchingConfigResolved> {
  try {
    await db.execute(sql`DELETE FROM matching_settings WHERE id = 'default'`);
  } catch (err) {
    logger.warn({ err }, "matching_settings reset failed");
    throw err;
  }
  invalidateMatchingConfigCache();
  return getMatchingConfig(process.env, { bypassCache: true });
}

/** Test helper */
export function resetMatchingConfigCacheForTests(): void {
  cache = null;
}
