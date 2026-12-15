/**
 * Fetch + cache GET /api/config/daily-topic for the Daily topic override.
 * Missing endpoint / timeout / bad JSON → null (UTC rotation) after retries.
 * Build 57 never called this; closed-test 58+ do.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";

import { apiOrigin } from "@/config/env";
import {
  applyAutomatedDailyTopic,
  applyDailyTopicOverride,
  peekDailyTopicOverrideId,
} from "./dailyTopic";
import {
  fetchDailyTopicOverrideWithRetries,
  parseDailyTopicOverrideBody,
  type DailyTopicFetchTiming,
  type DailyTopicOverrideBody,
} from "./dailyTopicOverrideRetry";

const CACHE_KEY = "samewave.dailyTopicOverride.v1";
/** Wall-clock budget while Render free tier cold-starts (often 30–60s). */
export const DAILY_TOPIC_TOTAL_BUDGET_MS = 60_000;
/** Per-attempt fetch timeout. */
export const DAILY_TOPIC_ATTEMPT_MS = 12_000;
/** Pause between attempts after a failure. */
export const DAILY_TOPIC_RETRY_GAP_MS = 2_500;

export type { DailyTopicOverrideBody };

const DEFAULT_TIMING: DailyTopicFetchTiming = {
  totalBudgetMs: DAILY_TOPIC_TOTAL_BUDGET_MS,
  attemptMs: DAILY_TOPIC_ATTEMPT_MS,
  retryGapMs: DAILY_TOPIC_RETRY_GAP_MS,
};

let testTiming: Partial<DailyTopicFetchTiming> | null = null;

function timing(): DailyTopicFetchTiming {
  return { ...DEFAULT_TIMING, ...testTiming };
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
    return parseDailyTopicOverrideBody(JSON.parse(raw) as unknown);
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

const listeners = new Set<() => void>();

function notifyListeners(): void {
  for (const listener of [...listeners]) listener();
}

/** Subscribe when the resolved Daily topic changes after fetch / cache hydrate. */
export function subscribeDailyTopicOverride(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

let cacheHydrated = false;
async function hydrateFromCacheOnce(): Promise<void> {
  if (cacheHydrated) return;
  cacheHydrated = true;
  const cached = await readCachedDailyTopicOverride();
  if (cached.overrideTopicId || cached.automatedTopicId) {
    applyParsed(cached);
    notifyListeners();
  }
}

let inFlight: Promise<string | null> | null = null;
let fetchGeneration = 0;

async function runFetchLoop(generation: number): Promise<string | null> {
  const url = `${apiOrigin()}/api/config/daily-topic`;
  const body = await fetchDailyTopicOverrideWithRetries(
    fetch,
    url,
    timing(),
    () => generation !== fetchGeneration,
  );

  if (generation !== fetchGeneration) return peekFetchedDailyTopicOverride();

  if (body) {
    await writeCache(body);
    applyParsed(body);
    notifyListeners();
    return body.overrideTopicId;
  }

  const cached = await readCachedDailyTopicOverride();
  if (cached.overrideTopicId || cached.automatedTopicId) {
    applyParsed(cached);
    notifyListeners();
    return cached.overrideTopicId;
  }

  return peekFetchedDailyTopicOverride();
}

function startBackgroundFetch(): Promise<string | null> {
  if (inFlight) return inFlight;
  const generation = fetchGeneration;
  inFlight = (async () => {
    try {
      return await runFetchLoop(generation);
    } finally {
      if (inFlight && generation === fetchGeneration) inFlight = null;
    }
  })();
  return inFlight;
}

/**
 * Kick off (or join) daily-topic fetch. Returns the current resolved id without
 * waiting for a slow cold start — screens should subscribe for updates.
 */
export async function fetchDailyTopicOverride(): Promise<string | null> {
  await hydrateFromCacheOnce();
  void startBackgroundFetch();
  return peekFetchedDailyTopicOverride();
}

/** Wait for the in-flight fetch (retries included) before uploading Today's topic. */
export async function waitForDailyTopicOverrideForUpload(): Promise<string | null> {
  await hydrateFromCacheOnce();
  return startBackgroundFetch();
}

/** Re-fetch when the app returns to the foreground. */
export function refreshDailyTopicOverrideOnForeground(): void {
  fetchGeneration += 1;
  inFlight = null;
  void startBackgroundFetch();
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

export function __setDailyTopicOverrideTestTimingForTests(
  next: Partial<DailyTopicFetchTiming> | null,
): void {
  testTiming = next;
}

export async function __resetDailyTopicOverrideClientForTests(): Promise<void> {
  fetchGeneration += 1;
  inFlight = null;
  cacheHydrated = false;
  listeners.clear();
  testTiming = null;
  resetDailyTopicOverrideClientForTests();
  try {
    await AsyncStorage.removeItem(CACHE_KEY);
  } catch {
    /* ignore */
  }
}