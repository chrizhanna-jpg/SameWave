/**
 * Local topic-suggestion queue + promoted extras for the maintenance loop.
 *
 * Free-text "Something else" entries are queued here (and on the server as
 * theme `s:…` when upload reaches the API). They never participate in
 * matching until promoted.
 *
 * Promote / merge / leave are moderators-only: requireTopicModerator() plus
 * POST /api/catalog/topic-suggestions/* which re-checks on the server.
 * UI_SHOTS builds may promote locally without the network.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";

import { apiOrigin } from "@/config/env";
import {
  moderatorRequestHeaders,
  requireTopicModerator,
} from "@/core/moderator";
import { uiShotsBuildEnabled } from "@/core/uiShots";
import {
  TOPIC_SUGGESTION_PREFIX,
  setPromotedTopicsCache,
  topicSuggestionLabel,
  type Topic,
} from "@/data/topics";

const QUEUE_KEY = "sw2:device:topicSuggestionQueue";
const PROMOTED_KEY = "sw2:device:promotedTopics";

export type TopicSuggestionRow = {
  id: string;
  label: string;
  count: number;
  updatedAt: string;
};

type Listener = () => void;
const listeners = new Set<Listener>();

let queueCache: TopicSuggestionRow[] | null = null;
let promotedCache: Topic[] | null = null;

function publish() {
  for (const listener of listeners) listener();
}

export function subscribeTopicSuggestions(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

async function readJson<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

async function writeJson(key: string, value: unknown): Promise<void> {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* keep in-memory */
  }
}

export async function loadTopicSuggestionQueue(): Promise<TopicSuggestionRow[]> {
  if (queueCache) return queueCache;
  queueCache = await readJson<TopicSuggestionRow[]>(QUEUE_KEY, []);
  return queueCache;
}

export async function loadPromotedTopics(): Promise<Topic[]> {
  if (promotedCache) {
    setPromotedTopicsCache(promotedCache);
    return promotedCache;
  }
  promotedCache = await readJson<Topic[]>(PROMOTED_KEY, []);
  setPromotedTopicsCache(promotedCache);
  return promotedCache;
}

export async function enqueueTopicSuggestion(rawLabel: string): Promise<TopicSuggestionRow> {
  const label = rawLabel.trim().replace(/\s+/g, " ").slice(0, 60);
  if (!label) throw new Error("Topic suggestion is empty");
  const id = `${TOPIC_SUGGESTION_PREFIX}${label}`;
  const rows = [...(await loadTopicSuggestionQueue())];
  const existing = rows.find((r) => r.id.toLowerCase() === id.toLowerCase());
  const now = new Date().toISOString();
  let row: TopicSuggestionRow;
  if (existing) {
    row = { ...existing, label, count: existing.count + 1, updatedAt: now };
    queueCache = rows.map((r) => (r.id === existing.id ? row : r));
  } else {
    row = { id, label, count: 1, updatedAt: now };
    queueCache = [row, ...rows];
  }
  await writeJson(QUEUE_KEY, queueCache);
  publish();
  return row;
}

async function removeFromQueue(id: string): Promise<void> {
  const rows = await loadTopicSuggestionQueue();
  queueCache = rows.filter((r) => r.id !== id);
  await writeJson(QUEUE_KEY, queueCache);
  publish();
}

type ModeratorCallOptions = {
  getToken?: (opts?: { fresh?: boolean }) => Promise<string | null>;
};

async function postModeratorCatalog(
  path: "/catalog/topic-suggestions/promote" | "/catalog/topic-suggestions/dismiss",
  body: Record<string, unknown>,
  options?: ModeratorCallOptions,
): Promise<Record<string, unknown>> {
  let bearer = options?.getToken ? await options.getToken() : null;
  const origin = apiOrigin().replace(/\/+$/, "");
  let headers = await moderatorRequestHeaders(bearer);
  let response = await fetch(`${origin}/api${path}`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
  if (response.status === 401 && options?.getToken) {
    bearer = await options.getToken({ fresh: true });
    headers = await moderatorRequestHeaders(bearer);
    response = await fetch(`${origin}/api${path}`, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    });
  }
  let payload: Record<string, unknown> = {};
  try {
    const parsed: unknown = await response.json();
    if (parsed && typeof parsed === "object") payload = parsed as Record<string, unknown>;
  } catch {
    /* empty */
  }
  if (response.status === 403) {
    throw new Error("Only moderators can review topic suggestions");
  }
  if (!response.ok) {
    const message =
      typeof payload.error === "string" ? payload.error : `HTTP ${response.status}`;
    throw new Error(message);
  }
  return payload;
}

/**
 * Promote is intentionally unavailable in the app UI.
 * Chris (29 Nov): use the web moderation screen. This function still
 * refuses unless a moderator session can satisfy the server check — and
 * the Account review controls are removed so regular users have no path.
 */
export async function promoteTopicSuggestion(
  id: string,
  options?: {
    mergeInto?: Topic | null;
    title?: string;
    getToken?: (opts?: { fresh?: boolean }) => Promise<string | null>;
  },
): Promise<Topic | null> {
  if (!uiShotsBuildEnabled()) {
    await requireTopicModerator({ getToken: options?.getToken });
  }

  const rows = await loadTopicSuggestionQueue();
  const row = rows.find((r) => r.id === id);
  const label = options?.title?.trim() || row?.label || topicSuggestionLabel(id) || "";
  if (!label) return null;

  if (!uiShotsBuildEnabled()) {
    await postModeratorCatalog(
      "/catalog/topic-suggestions/promote",
      {
        label,
        ...(options?.title ? { title: options.title } : {}),
        ...(options?.mergeInto ? { mergeIntoWord: options.mergeInto.id } : {}),
      },
      { getToken: options?.getToken },
    );
  }

  if (options?.mergeInto) {
    await removeFromQueue(id);
    return options.mergeInto;
  }

  const slug = label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "")
    .slice(0, 32);
  const topic: Topic = {
    id: slug || `custom${Date.now().toString(36)}`,
    label,
    description: "Community topic — promoted from Something else",
    aliases: [],
  };
  const promoted = [...(await loadPromotedTopics())];
  if (!promoted.some((t) => t.id === topic.id)) {
    promoted.unshift(topic);
    promotedCache = promoted;
    setPromotedTopicsCache(promoted);
    await writeJson(PROMOTED_KEY, promoted);
  }
  await removeFromQueue(id);
  publish();
  return topic;
}

/** Leave / dismiss a suggestion. Moderators only. */
export async function dismissTopicSuggestion(
  id: string,
  options?: ModeratorCallOptions & { label?: string },
): Promise<void> {
  await requireTopicModerator({ getToken: options?.getToken });

  const rows = await loadTopicSuggestionQueue();
  const row = rows.find((r) => r.id === id);
  const label = options?.label?.trim() || row?.label || topicSuggestionLabel(id) || "";

  if (!uiShotsBuildEnabled() && label) {
    await postModeratorCatalog(
      "/catalog/topic-suggestions/dismiss",
      { label },
      { getToken: options?.getToken },
    );
  }

  await removeFromQueue(id);
}
