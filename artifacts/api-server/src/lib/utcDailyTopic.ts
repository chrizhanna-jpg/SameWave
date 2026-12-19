/**
 * UTC daily topic rotation (matches artifacts/same-same/core/dailyTopic.ts).
 * Used when no manual override or upload automation topic is active.
 */
import { TOPIC_CATALOG, topicCatalogLabel } from "../data/topicCatalog";
import { peekActiveExtraTopicIds } from "./presetCatalogActive";

/** Chris house/garden fourteen — same order as mobile TOPICS browse head. */
export const HOUSE_GARDEN_DAILY_IDS: readonly string[] = [
  "kitchenlight",
  "frontstep",
  "windowview",
  "houseplant",
  "gardenchair",
  "washingline",
  "doorway",
  "backyard",
  "morningmug",
  "bookshelf",
  "rainglass",
  "balconytable",
  "pethome",
  "eveninglamp",
] as const;

const SKIP_DAILY_IDS = new Set([
  "selfie",
  "objects",
  "furniture",
  "smallthing",
  "door",
  "ritual",
  "chores",
  "listening",
  "wearing",
]);

export function utcDayIndex(at: Date | number = Date.now()): number {
  const d = typeof at === "number" ? new Date(at) : at;
  return Math.floor(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) / 86_400_000,
  );
}

export type DailyTopicRef = { id: string; label: string };

function catalogTopicsForPool(): DailyTopicRef[] {
  const byId = new Map<string, DailyTopicRef>();
  for (const t of TOPIC_CATALOG) {
    byId.set(t.id, { id: t.id, label: t.label });
  }
  for (const id of peekActiveExtraTopicIds()) {
    if (!byId.has(id)) {
      const label = topicCatalogLabel(id) ?? id;
      byId.set(id, { id, label });
    }
  }
  return [...byId.values()];
}

/** Topics eligible for UTC daily rotation (built-ins + active catalog extras). */
export function dailyTopicPoolForUtc(): DailyTopicRef[] {
  const byId = new Map(catalogTopicsForPool().map((t) => [t.id, t]));
  const head: DailyTopicRef[] = [];
  for (const id of HOUSE_GARDEN_DAILY_IDS) {
    const topic = byId.get(id);
    if (topic) head.push(topic);
  }
  const headIds = new Set(head.map((t) => t.id));
  const rest = catalogTopicsForPool().filter(
    (t) => !SKIP_DAILY_IDS.has(t.id) && !headIds.has(t.id),
  );
  return [...head, ...rest];
}

export function utcDailyTopicFor(at: Date | number = Date.now()): DailyTopicRef {
  const pool = dailyTopicPoolForUtc();
  if (pool.length === 0) {
    const fallback = TOPIC_CATALOG[0];
    if (!fallback) throw new Error("No topics in catalog for UTC daily rotation");
    return fallback;
  }
  return pool[utcDayIndex(at) % pool.length]!;
}