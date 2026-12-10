/**
 * Fetch + cache GET /api/config/feelings. Merge into data/emotions.ts +
 * data/emotionMusic.ts. Failures → built-ins only.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";

import { apiOrigin } from "@/config/env";
import { applyServerFeelingsCatalog } from "@/data/emotions";
import { applyServerFeelingMusicKeys } from "@/data/emotionMusic";

const CACHE_KEY = "samewave.feelingsCatalog.v1";
const FETCH_MS = 2500;

export type FeelingCatalogRow = {
  id: string;
  label: string;
  aliases: string[];
  musicKey: string;
  sortOrder: number;
};

function parseFeelings(raw: unknown): FeelingCatalogRow[] {
  if (!raw || typeof raw !== "object") return [];
  const list = (raw as { feelings?: unknown }).feelings;
  if (!Array.isArray(list)) return [];
  const out: FeelingCatalogRow[] = [];
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const id = typeof row.id === "string" ? row.id.trim().toLowerCase() : "";
    if (!/^[a-z][a-z0-9]{1,63}$/.test(id)) continue;
    const label = typeof row.label === "string" ? row.label.trim() : "";
    if (!label) continue;
    const musicKey =
      typeof row.musicKey === "string"
        ? row.musicKey.trim().toLowerCase()
        : typeof row.music_key === "string"
          ? row.music_key.trim().toLowerCase()
          : id;
    const sortOrder =
      typeof row.sortOrder === "number"
        ? row.sortOrder
        : typeof row.sort_order === "number"
          ? row.sort_order
          : 0;
    const aliases = Array.isArray(row.aliases)
      ? row.aliases
          .filter((a): a is string => typeof a === "string")
          .map((a) => a.trim())
          .filter(Boolean)
      : [];
    out.push({ id, label, aliases, musicKey, sortOrder });
  }
  out.sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id));
  return out;
}

function publish(feelings: FeelingCatalogRow[]): void {
  applyServerFeelingsCatalog(feelings);
  applyServerFeelingMusicKeys(feelings);
}

export async function readCachedFeelingsCatalog(): Promise<FeelingCatalogRow[]> {
  try {
    const raw = await AsyncStorage.getItem(CACHE_KEY);
    if (!raw) return [];
    return parseFeelings(JSON.parse(raw) as unknown);
  } catch {
    return [];
  }
}

async function writeCache(feelings: FeelingCatalogRow[]): Promise<void> {
  try {
    await AsyncStorage.setItem(
      CACHE_KEY,
      JSON.stringify({ feelings }),
    );
  } catch {
    // in-memory merge still applies
  }
}

export async function fetchFeelingsCatalog(): Promise<FeelingCatalogRow[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_MS);
  try {
    const response = await fetch(`${apiOrigin()}/api/config/feelings`, {
      cache: "no-store",
      signal: controller.signal,
    });
    if (!response.ok) {
      const cached = await readCachedFeelingsCatalog();
      publish(cached);
      return cached;
    }
    const feelings = parseFeelings((await response.json()) as unknown);
    await writeCache(feelings);
    publish(feelings);
    return feelings;
  } catch {
    const cached = await readCachedFeelingsCatalog();
    publish(cached);
    return cached;
  } finally {
    clearTimeout(timer);
  }
}

export async function hydrateFeelingsCatalogFromCache(): Promise<void> {
  const cached = await readCachedFeelingsCatalog();
  publish(cached);
}