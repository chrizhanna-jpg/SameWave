/**
 * Fetch + cache GET /api/config/catalog for extra Topics and Feelings.
 * Merge into data/topics.ts + data/emotions.ts. Failures → built-ins only.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";

import { apiOrigin } from "@/config/env";
import { applyExtraEmotions } from "@/data/emotions";
import { applyExtraTopics } from "@/data/topics";

const CACHE_KEY = "samewave.presetCatalog.v1";
const FETCH_MS = 2500;

export type PresetCatalogBody = {
  topics: unknown[];
  emotions: unknown[];
};

function parseBody(raw: unknown): PresetCatalogBody {
  if (!raw || typeof raw !== "object") return { topics: [], emotions: [] };
  const topics = Array.isArray((raw as { topics?: unknown }).topics)
    ? ((raw as { topics: unknown[] }).topics)
    : [];
  const emotions = Array.isArray((raw as { emotions?: unknown }).emotions)
    ? ((raw as { emotions: unknown[] }).emotions)
    : [];
  return { topics, emotions };
}

function publish(body: PresetCatalogBody): void {
  applyExtraTopics(body.topics);
  applyExtraEmotions(body.emotions);
}

export async function readCachedPresetCatalog(): Promise<PresetCatalogBody> {
  try {
    const raw = await AsyncStorage.getItem(CACHE_KEY);
    if (!raw) return { topics: [], emotions: [] };
    return parseBody(JSON.parse(raw) as unknown);
  } catch {
    return { topics: [], emotions: [] };
  }
}

async function writeCache(body: PresetCatalogBody): Promise<void> {
  try {
    await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(body));
  } catch {
    // Memory apply still works.
  }
}

/**
 * Fetch preset catalog. Never throws.
 * 404 / timeout / bad JSON → last cache or empty (built-ins only).
 */
export async function fetchPresetCatalog(): Promise<PresetCatalogBody> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_MS);
  try {
    const response = await fetch(`${apiOrigin()}/api/config/catalog`, {
      cache: "no-store",
      signal: controller.signal,
    });
    if (!response.ok) {
      const cached = await readCachedPresetCatalog();
      publish(cached);
      return cached;
    }
    const next = parseBody((await response.json()) as unknown);
    await writeCache(next);
    publish(next);
    return next;
  } catch {
    const cached = await readCachedPresetCatalog();
    publish(cached);
    return cached;
  } finally {
    clearTimeout(timer);
  }
}

/** Apply cached catalog at startup before network (optional warm). */
export async function hydratePresetCatalogFromCache(): Promise<void> {
  const cached = await readCachedPresetCatalog();
  publish(cached);
}
