/**
 * Full Topic catalog theme ids for Match / candidates — beyond the legacy
 * daily-challenge CHALLENGES list in challengeTheme.ts.
 */
import {
  isKnownTopicId,
  TOPIC_CATALOG,
  topicCatalogLabel,
} from "../data/topicCatalog";
import {
  resolveChallengeThemeId,
  themeAdjacentIds as challengeAdjacentIds,
  themeExactMatchVariants as challengeExactVariants,
} from "./challengeTheme";

/** Extra topic neighbours for partial theme_score (keep aligned with app TOPIC_ADJACENCY). */
export const TOPIC_ADJACENCY: Readonly<Record<string, readonly string[]>> =
  Object.freeze({
    christmas_holidays: [
      "celebration",
      "party",
      "birthday",
      "festival",
      "treat",
    ],
    celebration: ["christmas_holidays", "party", "birthday", "festival"],
    party: ["celebration", "christmas_holidays", "birthday"],
    birthday: ["celebration", "party", "christmas_holidays"],
    festival: ["celebration", "christmas_holidays", "concert"],
    moonstars: ["sky", "sunset", "night", "nature", "mountains"],
    sky: ["moonstars", "sunset", "weather", "nature"],
    sunset: ["moonstars", "sky", "sunrise", "weather"],
    night: ["moonstars", "eveninglamp", "bedtime"],
  });

/** Query/upload strings → canonical topic id (catalog ids not in CHALLENGES). */
const TOPIC_THEME_ALIASES: Readonly<Record<string, string>> = Object.freeze({
  christmas: "christmas_holidays",
  xmas: "christmas_holidays",
  hanukkah: "christmas_holidays",
  diwali: "christmas_holidays",
  eid: "christmas_holidays",
  "christmas tree": "christmas_holidays",
  "festive season": "christmas_holidays",
  moon: "moonstars",
  stars: "moonstars",
  "night sky": "moonstars",
  "starry sky": "moonstars",
  stargazing: "moonstars",
});

const LABEL_TO_ID = new Map<string, string>(
  TOPIC_CATALOG.map((t) => [t.label.trim().toLowerCase(), t.id]),
);

/**
 * Canonical topic/challenge id for matching. Known catalog ids pass through;
 * labels and festive aliases resolve; otherwise legacy challenge resolver.
 */
export function resolveTopicThemeId(raw: string): string {
  const t = raw.trim().toLowerCase();
  if (!t) return "";
  if (isKnownTopicId(t)) return t;
  const fromLabel = LABEL_TO_ID.get(t);
  if (fromLabel) return fromLabel;
  const fromAlias = TOPIC_THEME_ALIASES[t];
  if (fromAlias && isKnownTopicId(fromAlias)) return fromAlias;
  const challenge = resolveChallengeThemeId(raw);
  if (isKnownTopicId(challenge)) return challenge;
  return challenge;
}

/** Strings that count as an exact theme match for `canonicalId` in candidates SQL. */
export function topicExactMatchVariants(canonicalId: string): string[] {
  const canonical = resolveTopicThemeId(canonicalId);
  if (!canonical) return [];
  const out = new Set<string>([canonical]);
  const label = topicCatalogLabel(canonical);
  if (label) {
    out.add(label.toLowerCase());
    out.add(label.toLowerCase().replace(/\s*&\s*/g, " and "));
  }
  for (const [alias, id] of Object.entries(TOPIC_THEME_ALIASES)) {
    if (id === canonical) out.add(alias);
  }
  for (const v of challengeExactVariants(canonical)) {
    out.add(v.toLowerCase());
  }
  return [...out];
}

export function topicAdjacentIds(canonicalId: string): string[] {
  const canonical = resolveTopicThemeId(canonicalId);
  if (!canonical) return [];
  const out = new Set<string>();
  for (const id of TOPIC_ADJACENCY[canonical] ?? []) {
    if (id !== canonical) out.add(id);
  }
  for (const id of challengeAdjacentIds(canonical)) {
    if (id !== canonical) out.add(id);
  }
  return [...out];
}