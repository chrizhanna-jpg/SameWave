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
} from "./dailyTopic";
import { topicFor } from "@/data/topics";

const CACHE_KEY = "samewave.dailyTopicOverride.v1";
/** Short so Home / Match do not stall when the API is undeployed. */
const FETCH_MS = 2500;

export type DailyTopicOverrideBody = {
  overrideTopicId: string | null;
  automatedTopicId?: string | null;
};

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
  return { overrideTopicId, automatedTopicId };
}

function applyParsed(body: DailyTopicOverrideBody): void {
  applyDailyTopicOverride(body.overrideTopicId);
  applyAutomatedDailyTopic(
    body.overrideTopicId ? null : body.automatedTopicId ?? null,
  );
}

export async function readCachedDailyTopicOverride(): Promise<DailyTopicOverrideBody> {
  try {
    const raw = await AsyncStorage.getItem(CACHE_KEY);
    if (!raw) return { overrideTopicId: null, automatedTopicId: null };
    return parseBody(JSON.parse(raw) as unknown);
  } catch {
    return { overrideTopicId: null, automatedTopicId: null };
  }
}

async function writeCache(body: DailyTopicOverrideBody): Promise<void> {
  try {
    await AsyncStorage.setItem(
      CACHE_KEY,
      JSON.stringify({
        overrideTopicId: body.overrideTopicId,
        automatedTopicId: body.automatedTopicId ?? null,
      } satisfies DailyTopicOverrideBody),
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
      applyParsed(cached);
      return cached.overrideTopicId;
    }
    const body = parseBody((await response.json()) as unknown);
    await writeCache(body);
    applyParsed(body);
    return body.overrideTopicId;
  } catch {
    const cached = await readCachedDailyTopicOverride();
    applyParsed(cached);
    return cached.overrideTopicId;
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