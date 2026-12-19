import { stripThemePrefixes } from "./challengeTheme";
import { isKnownTopicId } from "../data/topicCatalog";

const CATALOG_ID_RE = /^[a-z][a-z0-9]{1,63}$/;

function isValidCatalogId(id: string): boolean {
  return CATALOG_ID_RE.test(id);
}

/** Mirrors catalog.ts normalizeWord — keyed lookup for suggestions. */
export function normalizeSuggestionWord(raw: string): string {
  const trimmed = raw.trim();
  const withoutSuggestion = trimmed.toLowerCase().startsWith("s:")
    ? trimmed.slice(2)
    : trimmed;
  return stripThemePrefixes(withoutSuggestion);
}

/** Slug id for catalog_topics from the admin-facing promoted label. */
export function catalogTopicIdFromLabel(promotedLabel: string): string {
  const compact = promotedLabel
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "")
    .slice(0, 32);
  if (isValidCatalogId(compact) && !isKnownTopicId(compact)) return compact;

  const fromWord = normalizeSuggestionWord(promotedLabel)
    .replace(/[^a-z0-9]+/g, "")
    .slice(0, 31);
  const prefixed = `x${fromWord}`.slice(0, 32);
  if (isValidCatalogId(prefixed) && !isKnownTopicId(prefixed)) return prefixed;

  const fallback = `topic${fromWord || "custom"}`.slice(0, 32);
  return fallback;
}

/** Trim, drop empties, dedupe case-insensitively (first spelling wins). */
export function normalizePromoteAliasList(raw: unknown): string[] {
  const items = Array.isArray(raw) ? raw : [];
  const aliases: string[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    if (typeof item !== "string") continue;
    const t = item.trim();
    if (!t) continue;
    const key = t.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    aliases.push(t);
  }
  return aliases;
}

export function buildPromoteAliases(
  originalLabel: string,
  promotedLabel: string,
  extraAliases: string[] = [],
): string[] {
  const aliases: string[] = [];
  const seen = new Set<string>();
  const promotedKey = promotedLabel.trim().toLowerCase();
  const add = (value: string) => {
    const t = value.trim();
    if (!t) return;
    const key = t.toLowerCase();
    if (key === promotedKey) return;
    if (seen.has(key)) return;
    seen.add(key);
    aliases.push(t);
  };
  for (const a of extraAliases) add(a);
  if (originalLabel.trim().toLowerCase() !== promotedKey) {
    add(originalLabel);
  }
  return aliases;
}