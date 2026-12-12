import { apiOrigin } from "@/config/env";

/** Per-try budget — Render free tier cold start is often 30–60s. */
export const CLERK_CONFIG_ATTEMPT_MS = 28_000;
export const CLERK_CONFIG_ATTEMPTS = 3;
export const CLERK_CONFIG_RETRY_GAP_MS = 2_500;

/**
 * Fetch publishable Clerk key from the hosted API. Retries while Render wakes
 * so a single 15s abort does not surface "Can't reach SameWave".
 */
export async function fetchClerkPublishableKeyFromApi(
  options: {
    attemptMs?: number;
    attempts?: number;
    gapMs?: number;
    onAttempt?: (attempt: number) => void;
  } = {},
): Promise<string | null> {
  const attemptMs = options.attemptMs ?? CLERK_CONFIG_ATTEMPT_MS;
  const attempts = options.attempts ?? CLERK_CONFIG_ATTEMPTS;
  const gapMs = options.gapMs ?? CLERK_CONFIG_RETRY_GAP_MS;

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    options.onAttempt?.(attempt);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), attemptMs);
    try {
      const response = await fetch(`${apiOrigin()}/api/public/clerk-config`, {
        cache: "no-store",
        signal: controller.signal,
      });
      if (!response.ok) {
        if (attempt < attempts) {
          await sleep(gapMs);
          continue;
        }
        return null;
      }
      const body = (await response.json()) as { publishableKey?: unknown };
      const key =
        typeof body.publishableKey === "string" && body.publishableKey.trim()
          ? body.publishableKey.trim()
          : null;
      if (key) return key;
    } catch {
      if (attempt < attempts) {
        await sleep(gapMs);
        continue;
      }
      return null;
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}