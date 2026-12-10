/**
 * Emotions offered when sending a Ripple — one flat list.
 *
 * Base list from Chris (18). Additions (flag in report / PR):
 *   • Calm — peaceful / low-arousal feeling he asked to include
 *   • Grateful — everyday warm thanks at the same grain as Caring / Hopeful
 *   • Wonder (id awe) — separate from Surprised (id wonder); default song is
 *     the existing Wonder music vibe
 *   • Tired — worn out / low energy; default song is the existing Tired vibe
 *   • Relaxing — unwinding / at ease; default song is the existing Relaxed vibe
 *   • Rest — taking a break / recuperating; default song is the existing Content vibe
 *   • Stressful — under pressure / strained (distinct from Frustrated)
 *   • Intense — high-arousal, charged (distinct from Passionate)
 *   • Weird — odd / strange / a bit off (near Surprised · Wonder)
 *   • Curious — wanting to look closer or understand more
 *   • Beautiful — moved by something lovely you noticed
 *   • Celebrating — festive joy at an occasion or milestone
 *
 * Feeling ids are persisted as `photos.emotion` (see
 * artifacts/api-server/src/lib/allowedEmotions.ts). Keep those lists in sync.
 * Song / vibe clips use a separate `musicGenre` whitelist.
 *
 * Preset-only: typing never saves free text — it only filters this list.
 *
 * Approved by Chris — edit this file only when intentionally changing the list.
 */

import { humanizePresetId } from "../core/presetLabel";
import { closestPresets } from "./typeahead";

export interface Emotion {
  id: string;
  label: string;
  /** One short line shown under the label in type-ahead. */
  description: string;
  /** Other emotion ids that count as a partial match. */
  related: readonly string[];
  /** Extra words that surface this Feeling in type-ahead. */
  aliases: readonly string[];
}

/**
 * Happy · Fun† · Overjoyed · Love · Caring · Connected · Passionate · Intense† ·
 * Hopeful · Grateful† · Strength · Surprised · Wonder† · Weird† · Calm† ·
 * Relaxing† · Rest† · Tired† · Sad · Lonely · Loss · Hurt · Shame · Scared ·
 * Anger · Frustrated · Stressful† · Disgust
 *
 * † Additions beyond Chris's draft.
 *
 * Id notes where the label and feeling id differ:
 *   Happy → joy, Connected → romance, Passionate → passion,
 *   Intense → intense (song → passion), Hopeful → hope, Grateful → gratitude,
 *   Strength → pride, Surprised → wonder, Wonder → awe,
 *   Curious → curious (song → fascinated),
 *   Beautiful → beautiful (song → beautiful),
 *   Weird → weird (song → weird),
 *   Relaxing → relaxing (song → relaxed), Rest → rest (song → content),
 *   Loss → grief, Hurt → heartbroken,
 *   Shame → longing (closest allowed self-conscious unease),
 *   Frustrated → stress, Stressful → stressful (song → stress),
 *   Disgust → fear (aversion; Scared already takes scared).
 */
export const EMOTIONS: readonly Emotion[] = [
  {
    id: "joy",
    label: "Happy",
    description: "A simple, bright good mood",
    related: ["fun", "overjoyed", "hope", "pride", "wonder", "gratitude", "awe", "celebrating"],
    aliases: ["glad", "cheerful", "smiling", "contented", "upbeat", "good mood"],
  },
  {
    id: "fun",
    label: "Fun",
    description: "Playful, light, and enjoying it",
    related: ["joy", "overjoyed", "passion", "hope", "wonder", "weird", "celebrating", "laughing"],
    aliases: ["playful", "amusing", "entertaining", "lighthearted", "enjoying", "a laugh"],
  },
  {
    id: "laughing",
    label: "Laughing",
    description: "Amused, laughing out loud",
    related: ["fun", "joy", "overjoyed"],
    aliases: ["funny", "hilarious", "lol", "cracking up", "amused"],
  },
  {
    id: "overjoyed",
    label: "Overjoyed",
    description: "Bursting with delight",
    related: ["joy", "fun", "passion", "wonder", "hope", "awe", "celebrating"],
    aliases: ["ecstatic", "thrilled", "elated", "delighted", "buzzing"],
  },
  {
    id: "celebrating",
    label: "Celebrating",
    description: "Festive joy at an occasion or milestone",
    related: ["joy", "overjoyed", "fun", "pride", "gratitude", "hope"],
    aliases: [
      "celebration",
      "party mood",
      "festive",
      "rejoicing",
      "toasting",
      "merry",
      "jubilant",
      "cheers",
    ],
  },
  {
    id: "love",
    label: "Love",
    description: "Warmth for someone or something dear",
    related: ["caring", "romance", "joy", "hope", "gratitude"],
    aliases: ["loving", "adore", "affection", "heartfelt"],
  },
  {
    id: "caring",
    label: "Caring",
    description: "Soft concern and looking after",
    related: ["love", "romance", "calm", "hope", "gratitude"],
    aliases: ["tender", "nurturing", "kind", "gentle care"],
  },
  {
    id: "romance",
    label: "Connected",
    description: "Close to someone — in sync",
    related: ["love", "caring", "hope", "calm"],
    aliases: ["close", "together", "intimate", "bonded", "in sync"],
  },
  {
    id: "passion",
    label: "Passionate",
    description: "Fired up and all-in",
    related: ["overjoyed", "love", "romance", "pride", "intense"],
    aliases: ["fervent", "driven", "all in", "fired up"],
  },
  {
    id: "intense",
    label: "Intense",
    description: "Charged, high-energy, fully on",
    related: ["passion", "overjoyed", "anger", "stressful", "pride"],
    aliases: ["charged", "heightened", "amped", "full on", "high energy"],
  },
  {
    id: "hope",
    label: "Hopeful",
    description: "Looking forward with light ahead",
    related: ["joy", "love", "pride", "caring", "gratitude", "awe"],
    aliases: ["optimistic", "looking forward", "encouraged", "bright side"],
  },
  {
    id: "gratitude",
    label: "Grateful",
    description: "Quiet thanks for what's here",
    related: ["love", "caring", "hope", "calm", "joy"],
    aliases: ["thankful", "appreciative", "blessed", "thanks"],
  },
  {
    id: "pride",
    label: "Strength",
    description: "Steady and capable",
    related: ["hope", "joy", "passion", "calm"],
    aliases: ["proud", "strong", "capable", "confident", "resilient"],
  },
  {
    id: "wonder",
    label: "Surprised",
    description: "Caught off guard — unexpected",
    related: ["overjoyed", "joy", "fear", "scared", "awe", "weird"],
    aliases: ["astonished", "shocked", "startled", "unexpected", "wow"],
  },
  {
    id: "awe",
    label: "Wonder",
    description: "Struck by beauty or mystery",
    related: ["joy", "overjoyed", "hope", "calm", "wonder", "weird", "beautiful"],
    aliases: ["awe", "amazed", "marvel", "magical", "breathtaking", "sublime"],
  },
  {
    id: "beautiful",
    label: "Beautiful",
    description: "Moved by something lovely you noticed",
    related: ["awe", "love", "gratitude", "joy", "hope"],
    aliases: [
      "lovely",
      "gorgeous",
      "stunning",
      "pretty",
      "radiant",
      "breathtaking",
      "attractive",
    ],
  },
  {
    id: "curious",
    label: "Curious",
    description: "Wanting to look closer or understand more",
    related: ["awe", "wonder", "hope", "fun"],
    aliases: [
      "inquisitive",
      "intrigued",
      "interesting",
      "wondering",
      "eager to learn",
      "questioning",
      "nosy",
      "exploring",
    ],
  },
  {
    id: "weird",
    label: "Weird",
    description: "Odd, strange or just a bit off",
    related: ["wonder", "fun", "awe", "curious"],
    aliases: [
      "odd",
      "strange",
      "bizarre",
      "quirky",
      "peculiar",
      "unusual",
      "surreal",
      "funny peculiar",
    ],
  },
  {
    id: "calm",
    label: "Calm",
    description: "Peaceful, unhurried, settled",
    related: ["caring", "romance", "hope", "gratitude", "lonely", "awe", "tired", "relaxing", "rest"],
    aliases: ["peaceful", "serene", "quiet", "still", "settled"],
  },
  {
    id: "relaxing",
    label: "Relaxing",
    description: "Unwinding, at ease, letting go",
    related: ["calm", "tired", "gratitude", "caring", "romance", "hope", "rest"],
    aliases: ["relaxed", "unwind", "chill", "easygoing", "laid back"],
  },
  {
    id: "rest",
    label: "Rest",
    description: "Taking a break, recuperating",
    related: ["calm", "relaxing", "tired", "gratitude", "caring"],
    aliases: ["resting", "recharge", "pause", "break", "downtime", "recuperate"],
  },
  {
    id: "tired",
    label: "Tired",
    description: "Worn out, low on energy",
    related: ["calm", "stress", "sad", "lonely", "relaxing", "rest"],
    aliases: ["sleepy", "exhausted", "worn out", "weary", "drained", "fatigued"],
  },
  {
    id: "sad",
    label: "Sad",
    description: "Heavy or downhearted",
    related: ["lonely", "grief", "heartbroken", "longing", "tired"],
    aliases: ["unhappy", "down", "blue", "melancholy", "tearful"],
  },
  {
    id: "lonely",
    label: "Lonely",
    description: "Missing company or closeness",
    related: ["sad", "grief", "heartbroken", "calm", "tired"],
    aliases: ["alone", "isolated", "missing someone", "solitary"],
  },
  {
    id: "grief",
    label: "Loss",
    description: "Missing what or who is gone",
    related: ["sad", "lonely", "heartbroken", "longing"],
    aliases: ["mourning", "bereft", "grieving", "gone"],
  },
  {
    id: "heartbroken",
    label: "Hurt",
    description: "Wounded by something that cut deep",
    related: ["sad", "grief", "lonely", "anger"],
    aliases: ["hurt", "aching", "broken-hearted", "wounded", "pain"],
  },
  {
    id: "longing",
    label: "Shame",
    description: "Self-conscious unease or regret",
    related: ["sad", "lonely", "stress", "heartbroken"],
    aliases: ["embarrassed", "ashamed", "guilty", "awkward", "self-conscious"],
  },
  {
    id: "scared",
    label: "Scared",
    description: "Afraid of what might happen",
    related: ["fear", "anger", "sad", "wonder"],
    aliases: ["afraid", "frightened", "anxious", "nervous", "worried"],
  },
  {
    id: "anger",
    label: "Anger",
    description: "Hot, sharp, or bristling",
    related: ["stress", "fear", "heartbroken", "longing"],
    aliases: ["angry", "mad", "furious", "irritated", "cross"],
  },
  {
    id: "stress",
    label: "Frustrated",
    description: "Blocked, tense, or fed up",
    related: ["anger", "longing", "sad", "scared", "tired", "stressful"],
    aliases: ["annoyed", "fed up", "tense", "impatient"],
  },
  {
    id: "stressful",
    label: "Stressful",
    description: "Under pressure, strained, wound up",
    related: ["stress", "anger", "scared", "tired", "intense"],
    aliases: ["stressed", "under pressure", "wound up", "overwhelmed", "strained"],
  },
  {
    id: "fear",
    label: "Disgust",
    description: "Turned off or repelled",
    related: ["anger", "scared", "stress", "sad"],
    aliases: ["revolted", "grossed out", "aversion", "repelled", "yuck"],
  },
];

/** Shown before the person types — a calm cross-section, not the full list. */
export const POPULAR_EMOTIONS: readonly string[] = [
  "joy",
  "calm",
  "love",
  "gratitude",
  "awe",
  "hope",
];

export const SUGGESTION_LIMIT = 6;

export const EMOTION_IDS: readonly string[] = EMOTIONS.map((e) => e.id);

const BUILTIN_BY_ID = new Map(EMOTIONS.map((e) => [e.id, e] as const));

/** Legacy extras from GET /api/config/catalog (catalog_emotions). */
let legacyExtras: Emotion[] = [];

/** Full catalog from GET /api/config/feelings (catalog_feelings). */
let serverCatalog: {
  order: string[];
  disabled: Set<string>;
  overrides: Map<string, { label: string; aliases: readonly string[] }>;
  added: Emotion[];
} | null = null;

export function applyExtraEmotions(list: readonly unknown[]): void {
  const next: Emotion[] = [];
  const seen = new Set<string>();
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const id = typeof row.id === "string" ? row.id.trim().toLowerCase() : "";
    if (!/^[a-z][a-z0-9]{1,63}$/.test(id) || BUILTIN_BY_ID.has(id) || seen.has(id)) {
      continue;
    }
    const label = typeof row.label === "string" ? row.label.trim() : "";
    if (!label) continue;
    const description =
      typeof row.description === "string" ? row.description.trim() : "";
    const aliases = Array.isArray(row.aliases)
      ? row.aliases
          .filter((a): a is string => typeof a === "string")
          .map((a) => a.trim())
          .filter(Boolean)
      : [];
    const related = Array.isArray(row.related)
      ? row.related
          .filter((a): a is string => typeof a === "string")
          .map((a) => a.trim().toLowerCase())
          .filter(Boolean)
      : [];
    seen.add(id);
    next.push({ id, label, description, aliases, related });
  }
  legacyExtras = next;
}

export type ServerFeelingRow = {
  id: string;
  label: string;
  aliases: readonly string[];
  sortOrder: number;
};

export function applyServerFeelingsCatalog(list: readonly ServerFeelingRow[]): void {
  if (list.length === 0) {
    serverCatalog = null;
    return;
  }
  const order: string[] = [];
  const disabled = new Set<string>();
  const overrides = new Map<string, { label: string; aliases: readonly string[] }>();
  const added: Emotion[] = [];
  const activeIds = new Set(list.map((r) => r.id));
  for (const row of list) {
    order.push(row.id);
    overrides.set(row.id, { label: row.label, aliases: row.aliases });
  }
  for (const builtin of EMOTIONS) {
    if (!activeIds.has(builtin.id)) disabled.add(builtin.id);
  }
  for (const row of list) {
    if (BUILTIN_BY_ID.has(row.id)) continue;
    const alreadyLegacy = legacyExtras.find((e) => e.id === row.id);
    added.push(
      alreadyLegacy ?? {
        id: row.id,
        label: row.label,
        description: "",
        aliases: [...row.aliases],
        related: [],
      },
    );
  }
  serverCatalog = { order, disabled, overrides, added };
}

export function resetExtraEmotionsForTests(): void {
  legacyExtras = [];
  serverCatalog = null;
}

function mergeEmotion(base: Emotion): Emotion {
  const o = serverCatalog?.overrides.get(base.id);
  if (!o) return base;
  return { ...base, label: o.label, aliases: o.aliases };
}

function orderedEmotionList(): Emotion[] {
  if (!serverCatalog) {
    return legacyExtras.length === 0
      ? [...EMOTIONS]
      : [...EMOTIONS, ...legacyExtras];
  }
  const byId = new Map<string, Emotion>();
  for (const e of EMOTIONS) {
    if (serverCatalog.disabled.has(e.id)) continue;
    byId.set(e.id, mergeEmotion(e));
  }
  for (const e of serverCatalog.added) {
    if (!byId.has(e.id)) byId.set(e.id, mergeEmotion(e));
  }
  for (const e of legacyExtras) {
    if (!byId.has(e.id)) byId.set(e.id, e);
  }
  const out: Emotion[] = [];
  for (const id of serverCatalog.order) {
    const emotion = byId.get(id);
    if (emotion) {
      out.push(emotion);
      byId.delete(id);
    }
  }
  for (const emotion of byId.values()) out.push(emotion);
  return out;
}

export function allEmotions(): readonly Emotion[] {
  return orderedEmotionList();
}

export function emotionFor(id: string | null | undefined): Emotion | null {
  if (!id) return null;
  const key = id.trim().toLowerCase();
  if (serverCatalog?.disabled.has(key)) return null;
  const base = BUILTIN_BY_ID.get(key);
  if (base) return mergeEmotion(base);
  return (
    serverCatalog?.added.find((e) => e.id === key) ??
    legacyExtras.find((e) => e.id === key) ??
    null
  );
}

/** Label for UI — known entry, else title-cased id (older-client friendly). */
export function emotionDisplayLabel(id: string | null | undefined): string | null {
  if (!id) return null;
  return emotionFor(id)?.label ?? humanizePresetId(id);
}

/** Default related-feeling strength; overridable via matching config. */
export const DEFAULT_RELATED_EMOTION_FACTOR = 0.45;

/** How close two emotions are for matching: 1 exact, partial related, else 0. */
export function emotionAffinity(
  a: string | null | undefined,
  b: string | null | undefined,
  relatedFactor: number = DEFAULT_RELATED_EMOTION_FACTOR,
): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const left = emotionFor(a);
  const right = emotionFor(b);
  if (left?.related.includes(b) || right?.related.includes(a)) {
    const factor = Number.isFinite(relatedFactor) ? relatedFactor : DEFAULT_RELATED_EMOTION_FACTOR;
    return Math.min(1, Math.max(0, factor));
  }
  return 0;
}

/**
 * Type-ahead for Feeling. Empty query → no suggestions (compose shows the
 * input alone). Otherwise match label, id, aliases, description, and related
 * labels — then keep the top few. Always presets only; never invents a custom
 * Feeling. When nothing scores a direct hit, returns the closest presets.
 */
export function filterEmotions(query: string, limit = SUGGESTION_LIMIT): Emotion[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];

  const pool = allEmotions();
  const labelById = new Map(pool.map((e) => [e.id, e.label.toLowerCase()] as const));
  const scored = pool.map((emotion) => {
    const label = emotion.label.toLowerCase();
    const id = emotion.id.toLowerCase();
    const description = emotion.description.toLowerCase();
    let score = 0;
    if (label === q || id === q) score = 100;
    else if (label.startsWith(q) || id.startsWith(q)) score = 80;
    else if (label.includes(q)) score = 55;
    else if (description.includes(q)) score = 35;
    for (const alias of emotion.aliases) {
      const a = alias.toLowerCase().trim();
      if (!a) continue;
      if (a === q) score = Math.max(score, 90);
      else if (a.startsWith(q)) score = Math.max(score, 70);
      else if (q.length >= 3 && a.includes(q)) score = Math.max(score, 40);
    }
    for (const relatedId of emotion.related) {
      const relatedLabel = labelById.get(relatedId) ?? "";
      if (relatedLabel === q || relatedId === q) score = Math.max(score, 45);
      else if (relatedLabel.startsWith(q) || relatedId.startsWith(q)) score = Math.max(score, 30);
    }
    return { emotion, score };
  }).filter((row) => row.score > 0);

  scored.sort((a, b) => b.score - a.score || a.emotion.label.localeCompare(b.emotion.label));
  if (scored.length > 0) return scored.slice(0, limit).map((row) => row.emotion);
  return closestPresets(
    pool,
    q,
    (emotion) => [
      emotion.label,
      emotion.id,
      emotion.description,
      ...emotion.aliases,
      ...emotion.related.map((id) => labelById.get(id) ?? id),
    ],
    limit,
  );
}
