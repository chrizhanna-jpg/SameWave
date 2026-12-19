/**
 * Promote / dismiss "Something else" topic suggestions (theme `s:…`).
 */
import { and, eq, sql } from "drizzle-orm";
import {
  db,
  photosTable,
  themeCatalogTable,
  submittedWordDismissedTable,
} from "@workspace/db";
import { isKnownTopicId } from "../data/topicCatalog";
import {
  refreshPresetCatalogActiveIds,
  upsertCatalogTopic,
} from "./presetCatalog";
import {
  buildPromoteAliases,
  catalogTopicIdFromLabel,
  normalizePromoteAliasList,
  normalizeSuggestionWord,
} from "./topicSuggestionWord";

export {
  buildPromoteAliases,
  catalogTopicIdFromLabel,
  normalizePromoteAliasList,
  normalizeSuggestionWord,
} from "./topicSuggestionWord";

export const TOPIC_PROMOTE_EMOJI = "✨";
export const TOPIC_PROMOTE_MUSIC = "calm";
const PROMOTE_DESCRIPTION =
  "Community topic — promoted from Something else";

export async function retagPhotosForPromotedSuggestion(
  word: string,
  topicId: string,
): Promise<number> {
  const rows = await db
    .select({ theme: photosTable.theme })
    .from(photosTable)
    .where(
      and(
        eq(photosTable.status, "active"),
        sql`lower(trim(${photosTable.theme})) like ${"s:%"}`,
      ),
    );

  const themesToUpdate = new Set<string>();
  for (const row of rows) {
    const theme = (row.theme ?? "").trim();
    if (!theme) continue;
    if (normalizeSuggestionWord(theme) === word) themesToUpdate.add(theme);
  }

  let updated = 0;
  for (const theme of themesToUpdate) {
    const result = await db
      .update(photosTable)
      .set({ theme: topicId })
      .where(and(eq(photosTable.status, "active"), eq(photosTable.theme, theme)));
    updated += result.rowCount ?? 0;
  }
  return updated;
}

export type PromoteTopicSuggestionArgs = {
  label: string;
  promotedLabel?: string;
  aliases?: string[];
  title?: string;
  mergeIntoWord?: string;
};

export type PromoteTopicSuggestionOk =
  | {
      ok: true;
      action: "merged";
      word: string;
      mergeInto: string;
    }
  | {
      ok: true;
      action: "promoted";
      word: string;
      topicId: string;
      liveLabel: string;
      photosRetagged: number;
      catalogTopicId: string;
    };

export type PromoteTopicSuggestionErr = { ok: false; status: number; error: string };

export async function promoteTopicSuggestion(
  args: PromoteTopicSuggestionArgs,
): Promise<PromoteTopicSuggestionOk | PromoteTopicSuggestionErr> {
  const originalLabel = args.label.trim().replace(/\s+/g, " ");
  if (!originalLabel || originalLabel.length > 60) {
    return { ok: false, status: 400, error: "label required" };
  }

  const word = normalizeSuggestionWord(originalLabel);
  if (!word || word.length > 64) {
    return { ok: false, status: 400, error: "label required" };
  }

  const mergeInto =
    typeof args.mergeIntoWord === "string"
      ? normalizeSuggestionWord(args.mergeIntoWord)
      : "";

  if (mergeInto) {
    await db
      .insert(submittedWordDismissedTable)
      .values({ kind: "theme", word })
      .onConflictDoNothing({
        target: [
          submittedWordDismissedTable.kind,
          submittedWordDismissedTable.word,
        ],
      });
    return { ok: true, action: "merged", word, mergeInto };
  }

  const promotedRaw =
    typeof args.promotedLabel === "string"
      ? args.promotedLabel.trim().replace(/\s+/g, " ")
      : "";
  const liveLabel = (promotedRaw || originalLabel).slice(0, 80);
  if (!liveLabel) {
    return { ok: false, status: 400, error: "label required" };
  }

  const title =
    typeof args.title === "string" && args.title.trim().length > 0
      ? args.title.trim().slice(0, 80)
      : liveLabel;

  const topicId = catalogTopicIdFromLabel(liveLabel);
  if (isKnownTopicId(topicId)) {
    return { ok: false, status: 400, error: "conflicts with builtin topic id" };
  }

  const aliases = buildPromoteAliases(
    originalLabel,
    liveLabel,
    args.aliases ?? [],
  );
  const catalogResult = await upsertCatalogTopic({
    id: topicId,
    label: liveLabel,
    description: PROMOTE_DESCRIPTION,
    aliases,
    active: true,
  });
  if ("error" in catalogResult) {
    const status =
      catalogResult.error === "invalid id" ||
      catalogResult.error === "invalid label" ||
      catalogResult.error === "builtin id"
        ? 400
        : 500;
    return { ok: false, status, error: catalogResult.error };
  }

  await db
    .insert(themeCatalogTable)
    .values({
      word,
      kind: "theme",
      title,
      emoji: TOPIC_PROMOTE_EMOJI,
      musicRef: TOPIC_PROMOTE_MUSIC,
    })
    .onConflictDoUpdate({
      target: [themeCatalogTable.kind, themeCatalogTable.word],
      set: {
        title,
        emoji: TOPIC_PROMOTE_EMOJI,
        musicRef: TOPIC_PROMOTE_MUSIC,
        approvedAt: sql`now()`,
      },
    });

  await db
    .delete(submittedWordDismissedTable)
    .where(
      and(
        eq(submittedWordDismissedTable.kind, "theme"),
        eq(submittedWordDismissedTable.word, word),
      ),
    );

  const photosRetagged = await retagPhotosForPromotedSuggestion(word, topicId);
  await refreshPresetCatalogActiveIds();

  return {
    ok: true,
    action: "promoted",
    word,
    topicId,
    liveLabel,
    photosRetagged,
    catalogTopicId: topicId,
  };
}

export async function dismissTopicSuggestion(
  label: string,
): Promise<{ ok: true; word: string } | PromoteTopicSuggestionErr> {
  const cleaned = label.trim().replace(/\s+/g, " ");
  const word = normalizeSuggestionWord(cleaned);
  if (!word || word.length > 64) {
    return { ok: false, status: 400, error: "label required" };
  }
  await db
    .insert(submittedWordDismissedTable)
    .values({ kind: "theme", word })
    .onConflictDoNothing({
      target: [
        submittedWordDismissedTable.kind,
        submittedWordDismissedTable.word,
      ],
    });
  return { ok: true, word };
}