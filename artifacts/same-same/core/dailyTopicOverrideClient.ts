/**
 * Fetch + cache GET /api/config/daily-topic for the Daily topic override.
 * Missing endpoint / timeout / bad JSON → null (UTC rotation).
 * Build 57 never called this; closed-test 58+ do.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";

import { apiOrigin } from "@/config/env";
import {
  applyDailyTopicOverride,
  peekDailyTopicOverrideId,
} from "./dailyTopic";
import { topicFor } from "@/data/topics";

const CACHE_KEY = "samewave.dailyTopicOverride.v1";
/** Short so Home / Match do not stall when the API is undeployed. */
const FETCH_MS = 2500;

export type DailyTopicOverrideBody = {
  overrideTopicId: string | null;
};

function parseBody(raw: unknown): string | null {
  if (!raw || typeof raw !== "object") return null;
  const id = (raw as { overrideTopicId?: unknown }).overrideTopicId;
  if (id == null) return null;
  if (typeof id !== "string") return null;
  const trimmed = id.trim();
  if (!trimmed) return null;
  return topicFor(trimmed) ? trimmed : null;
}

export async function readCachedDailyTopicOverride(): Promise<string | null> {
  try {
    const raw = await AsyncStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    return parseBody(JSON.parse(raw) as unknown);
  } catch {
    return null;
  }
}

async function writeCache(overrideTopicId: string | null): Promise<void> {
  try {
    await AsyncStorage.setItem(
      CACHE_KEY,
      JSON.stringify({ overrideTopicId } satisfies DailyTopicOverrideBody),
    );
  } catch {
    // Memory apply still works.
  }
}

/**
 * Fetch Daily topic override. Never throws.
 * Failures / 404 → last cache or null (UTC rotation).
 * Always publishes into dailyTopicFor via applyDailyTopicOverride.
 */
export async function fetchDailyTopicOverride(): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_MS);
  try {
    const response = await fetch(`${apiOrigin()}/api/config/daily-topic`, {
      cache: "no-store",
      signal: controller.signal,
    });
    if (!response.ok) {
      const cached = await readCachedDailyTopicOverride();
      applyDailyTopicOverride(cached);
      return cached;
    }
    const body = (await response.json()) as unknown;
    const next = parseBody(body);
    await writeCache(next);
    applyDailyTopicOverride(next);
    return next;
  } catch {
    const cached = await readCachedDailyTopicOverride();
    applyDailyTopicOverride(cached);
    return cached;
  } finally {
    clearTimeout(timer);
  }
}

/** Sync peek after a prior fetch/apply. */
export function peekFetchedDailyTopicOverride(): string | null {
  return peekDailyTopicOverrideId();
}

/** Test helper — clear in-memory override only (storage untouched). */
export function resetDailyTopicOverrideClientForTests(): void {
  applyDailyTopicOverride(null);
}
