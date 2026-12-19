export const TOPIC_PUSH_TITLE_MAX = 80;
export const TOPIC_PUSH_BODY_MAX = 200;

export function defaultTopicPushCopy(topicLabel: string): {
  title: string;
  body: string;
} {
  const label = topicLabel.trim() || "Today";
  return {
    title: `🌊 Today's topic: ${label}`,
    body:
      "A fresh SameWave topic is live — snap a moment and see who's on your wavelength.",
  };
}

export type TopicPushInput =
  | { ok: true; title: string; body: string }
  | { ok: false; error: string; status: 400 };

export function validateTopicPushPayload(body: unknown): TopicPushInput {
  if (!body || typeof body !== "object") {
    return { ok: false, error: "JSON body required", status: 400 };
  }
  const raw = body as { title?: unknown; body?: unknown };
  if (typeof raw.title !== "string" || typeof raw.body !== "string") {
    return { ok: false, error: "title and body must be strings", status: 400 };
  }
  const title = raw.title.trim();
  const text = raw.body.trim();
  if (!title) {
    return { ok: false, error: "title must not be empty", status: 400 };
  }
  if (!text) {
    return { ok: false, error: "body must not be empty", status: 400 };
  }
  if (title.length > TOPIC_PUSH_TITLE_MAX) {
    return {
      ok: false,
      error: `title must be at most ${TOPIC_PUSH_TITLE_MAX} characters`,
      status: 400,
    };
  }
  if (text.length > TOPIC_PUSH_BODY_MAX) {
    return {
      ok: false,
      error: `body must be at most ${TOPIC_PUSH_BODY_MAX} characters`,
      status: 400,
    };
  }
  return { ok: true, title, body: text };
}

/** True when a topic push was sent within the last `windowMs` (dashboard warning). */
export function topicPushSentRecently(
  recentSentAtIso: string | null | undefined,
  windowMs: number,
  nowMs: number = Date.now(),
): boolean {
  if (!recentSentAtIso) return false;
  const t = Date.parse(recentSentAtIso);
  if (!Number.isFinite(t)) return false;
  return nowMs - t < windowMs;
}