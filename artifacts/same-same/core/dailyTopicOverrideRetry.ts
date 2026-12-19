import { topicFor } from "@/data/topics";

export type DailyTopicOverrideBody = {
  overrideTopicId: string | null;
  automatedTopicId?: string | null;
};

export type DailyTopicFetchTiming = {
  totalBudgetMs: number;
  attemptMs: number;
  retryGapMs: number;
};

function parseOverrideId(raw: unknown): string | null {
  if (raw == null) return null;
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  return topicFor(trimmed) ? trimmed : null;
}

export function parseDailyTopicOverrideBody(raw: unknown): DailyTopicOverrideBody {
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

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchOnce(
  fetchImpl: typeof fetch,
  url: string,
  attemptMs: number,
  isCancelled: () => boolean,
): Promise<
  | { kind: "ok"; body: DailyTopicOverrideBody }
  | { kind: "http"; status: number }
  | { kind: "error" }
  | { kind: "cancelled" }
> {
  if (isCancelled()) return { kind: "cancelled" };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), attemptMs);
  try {
    const response = await fetchImpl(url, { cache: "no-store", signal: controller.signal });
    if (!response.ok) return { kind: "http", status: response.status };
    return { kind: "ok", body: parseDailyTopicOverrideBody((await response.json()) as unknown) };
  } catch {
    return { kind: "error" };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Retry daily-topic fetch until success, cancel, or the total budget is spent.
 */
export async function fetchDailyTopicOverrideWithRetries(
  fetchImpl: typeof fetch,
  url: string,
  timing: DailyTopicFetchTiming,
  isCancelled: () => boolean = () => false,
): Promise<DailyTopicOverrideBody | null> {
  const started = Date.now();
  while (Date.now() - started < timing.totalBudgetMs) {
    if (isCancelled()) return null;
    const remaining = timing.totalBudgetMs - (Date.now() - started);
    const thisAttemptMs = Math.min(timing.attemptMs, Math.max(500, remaining));
    const result = await fetchOnce(fetchImpl, url, thisAttemptMs, isCancelled);
    if (result.kind === "cancelled") return null;
    if (result.kind === "ok") return result.body;

    const hasTime = Date.now() - started + timing.retryGapMs < timing.totalBudgetMs;
    if (!hasTime) break;
    await sleep(timing.retryGapMs);
  }
  return null;
}