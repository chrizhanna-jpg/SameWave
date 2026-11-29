/**
 * Local topic-suggestion queue + promoted extras for the maintenance loop.
 *
 * Free-text "Something else" entries are queued here (and on the server as
 * theme `s:…` when upload reaches the API). They never participate in
 * matching until promoted. Promoted topics merge into the client Topic list
 * for this device; a full admin catalog approve remains available when an
 * admin token is configured.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";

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

export async function dismissTopicSuggestion(id: string): Promise<void> {
  const rows = await loadTopicSuggestionQueue();
  queueCache = rows.filter((r) => r.id !== id);
  await writeJson(QUEUE_KEY, queueCache);
  publish();
}

/**
 * Promote a suggestion into the official-on-device Topic list and remove it
 * from the queue. Merging into an existing official id is handled by the
 * caller passing `mergeInto`.
 */
export async function promoteTopicSuggestion(
  id: string,
  options?: { mergeInto?: Topic | null; title?: string },
): Promise<Topic | null> {
  const rows = await loadTopicSuggestionQueue();
  const row = rows.find((r) => r.id === id);
  const label = options?.title?.trim() || row?.label || topicSuggestionLabel(id) || "";
  if (!label) return null;

  if (options?.mergeInto) {
    await dismissTopicSuggestion(id);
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
  await dismissTopicSuggestion(id);
  publish();
  return topic;
}
