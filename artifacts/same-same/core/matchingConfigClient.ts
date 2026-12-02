/**
 * Fetch + cache GET /api/config/matching for Match.
 * Missing endpoint / timeout / bad JSON → built-in defaults (showAll true).
 */
import AsyncStorage from "@react-native-async-storage/async-storage";

import { apiOrigin } from "@/config/env";
import {
  DEFAULT_MATCHING_CONFIG,
  parseMatchingConfig,
  type MatchingConfig,
} from "./matchingConfig";

const CACHE_KEY = "samewave.matchingConfig.v1";
/** Short so Match load does not stall when the API is undeployed. */
const FETCH_MS = 2500;

let memory: MatchingConfig | null = null;

export function peekMatchingConfig(): MatchingConfig {
  return memory ?? DEFAULT_MATCHING_CONFIG;
}

function publish(next: MatchingConfig) {
  memory = next;
}

export async function readCachedMatchingConfig(): Promise<MatchingConfig> {
  try {
    const raw = await AsyncStorage.getItem(CACHE_KEY);
    if (!raw) return DEFAULT_MATCHING_CONFIG;
    return parseMatchingConfig(JSON.parse(raw) as unknown);
  } catch {
    return DEFAULT_MATCHING_CONFIG;
  }
}

async function writeCache(config: MatchingConfig): Promise<void> {
  try {
    await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(config));
  } catch {
    // Memory defaults still apply.
  }
}

/**
 * Fetch matching config. Never throws.
 * Failures / 404 (endpoint not deployed yet) → defaults or last cache.
 */
export async function fetchMatchingConfig(): Promise<MatchingConfig> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_MS);
  try {
    const response = await fetch(`${apiOrigin()}/api/config/matching`, {
      cache: "no-store",
      signal: controller.signal,
    });
    if (!response.ok) {
      const cached = await readCachedMatchingConfig();
      publish(cached);
      return cached;
    }
    const body = (await response.json()) as unknown;
    const next = parseMatchingConfig(body);
    await writeCache(next);
    publish(next);
    return next;
  } catch {
    const cached = await readCachedMatchingConfig();
    publish(cached);
    return cached;
  } finally {
    clearTimeout(timer);
  }
}

/** Test helper — reset in-memory cache between cases. */
export function resetMatchingConfigForTests(config: MatchingConfig | null = null): void {
  memory = config;
}
