/**
 * Fetch + cache GET /api/config/daily-topic for the Daily topic override.
 * Missing endpoint / timeout / bad JSON → null (UTC rotation).
 * Build 57 never called this; closed-test 58+ do.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";

import { apiOrigin } from "@/config/env";
import {
  applyAutomatedDailyTopic,
  applyDailyTopicOverride,
  peekDailyTopicOverrideId,
  utcDateKey,
} from "./dailyTopic";
import { topicFor } from "@/data/topics";

const CACHE_KEY_PREFIX = "samewave.dailyTopicOverride.v2";
/** Allow hosted API cold-start without flashing UTC fallback too soon. */
const FETCH_MS = 12_000;
const RETRY_DELAY_MS = 800;

export type DailyTopicOverrideBody = {
  overrideTopicId: string | null;
  automatedTopicId?: string | null;
  /** UTC day key when this payload was stored. */
  dayKey?: string | null;
};

function cacheKeyForDay(dayKey: string = utcDateKey()): string {
  return `${CACHE_KEY_PREFIX}.${dayKey}`;
}

function parseOverrideId(raw: unknown): string | null {
  if (raw == null) return null;
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  return topicFor(trimmed) ? trimmed : null;
}

function parseBody(raw: unknown): DailyTopicOverrideBody {
  if (!raw || typeof raw !== "object") {
    return { overrideTopicId: null, automatedTopicId: null };
  }
  const overrideTopicId = parseOverrideId(
    (raw as { overrideTopicId?: unknown }).overrideTopicId,
  );
  const automatedTopicId = parseOverrideId(
    (raw as { automatedTopicId?: unknown }).automatedTopicId,
  );
  const dayKey =
    typeof (raw as { dayKey?: unknown }).dayKey === "string"
      ? (raw as { dayKey: string }).dayKey
      : null;
  return { overrideTopicId, automatedTopicId, dayKey };
}

function applyParsed(body: DailyTopicOverrideBody): void {
  applyDailyTopicOverride(body.overrideTopicId);
  applyAutomatedDailyTopic(
    body.overrideTopicId ? null : body.automatedTopicId ?? null,
  );
}

export async function readCachedDailyTopicOverride(): Promise<DailyTopicOverrideBody> {
  const dayKey = utcDateKey();
  try {
    const raw =
      (await AsyncStorage.getItem(cacheKeyForDay(dayKey))) ??
      (await AsyncStorage.getItem(cacheKeyForDay()));
    if (!raw) return { overrideTopicId: null, automatedTopicId: null, dayKey };
    const body = parseBody(JSON.parse(raw) as unknown);
    return { ...body, dayKey: body.dayKey ?? dayKey };
  } catch {
    return { overrideTopicId: null, automatedTopicId: null, dayKey };
  }
}

async function writeCache(body: DailyTopicOverrideBody): Promise<void> {
  const dayKey = utcDateKey();
  const payload: DailyTopicOverrideBody = {
    overrideTopicId: body.overrideTopicId,
    automatedTopicId: body.automatedTopicId ?? null,
    dayKey,
  };
  try {
    await AsyncStorage.setItem(cacheKeyForDay(dayKey), JSON.stringify(payload));
  } catch {
    // Memory apply still works.
  }
}

async function fetchOnce(signal: AbortSignal): Promise<Response> {
  return fetch(`${apiOrigin()}/api/config/daily-topic`, {
    cache: "no-store",
    signal,
  });
}

/**
 * Fetch Daily topic override. Never throws.
 * Failures / 404 → last cache or null (UTC rotation).
 * Always publishes into dailyTopicFor via applyDailyTopicOverride.
 */
export async function fetchDailyTopicOverride(): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_MS);
  const applyCached = async () => {
    const cached = await readCachedDailyTopicOverride();
    applyParsed(cached);
    return cached.overrideTopicId;
  };
  try {
    let response = await fetchOnce(controller.signal);
    if (!response.ok && response.status >= 500) {
      await new Promise((r) => setTimeout(r, RETRY_DELAY_MS));
      response = await fetchOnce(controller.signal);
    }
    if (!response.ok) {
      return await applyCached();
    }
    const body = parseBody((await response.json()) as unknown);
    await writeCache(body);
    applyParsed(body);
    return body.overrideTopicId;
  } catch {
    return await applyCached();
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
  applyAutomatedDailyTopic(null);
}