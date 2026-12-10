/**
 * Resolve effective Daily topic (+ Feeling for dashboard) from manual override,
 * upload-driven automation, or client UTC fallback.
 */
export function utcDateKey(at: Date | number = Date.now()): string {
  const d = typeof at === "number" ? new Date(at) : at;
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
import {
  isDailyTopicAutomationEnabled,
  readDailyTopicAutomationConfig,
} from "./dailyTopicAutomationConfig";
import {
  pickDailyFromUploadCounts,
  type CountMap,
  type DailyTopicPickResult,
} from "./dailyTopicPicker";
import { emotionCatalogLabel } from "./emotionCatalogLabel";
import { fetchMomentUploadCounts } from "./momentUploadCounts";
import {
  isKnownTopicId,
  TOPIC_CATALOG,
  topicCatalogLabel,
} from "../data/topicCatalog";
import { peekActiveExtraTopicIds } from "./presetCatalogActive";
import { normalizeEmotion } from "./allowedEmotions";
import { peekActiveFeelingIds } from "./feelingsCatalog";
import { ALLOWED_EMOTIONS } from "./allowedEmotions";
import {
  readAutomationCacheDay,
  writeAutomationCacheDay,
} from "./ensureDailyTopicAutomationCache";
import {
  getDailyTopicOverrideAdmin,
  type DailyTopicOverrideAdmin,
} from "./dailyTopicOverride";

export type DailyTopicEffectiveSource = "manual" | "auto" | "utc";

export type DailyTopicPublicResolved = {
  overrideTopicId: string | null;
  automatedTopicId: string | null;
  automatedFeelingId: string | null;
  automationEnabled: boolean;
};

export type DailyTopicAdminResolved = DailyTopicOverrideAdmin & {
  effectiveSource: DailyTopicEffectiveSource;
  effectiveTopicId: string | null;
  effectiveTopicLabel: string | null;
  effectiveFeelingId: string | null;
  effectiveFeelingLabel: string | null;
  todaySummary: string;
  automationEnabled: boolean;
  automationWindowDays: number;
  automatedTopicId: string | null;
  automatedFeelingId: string | null;
  uploadCountsByTopic: CountMap;
  uploadCountsByFeeling: CountMap;
};

function allowedTopicIds(): Set<string> {
  const set = new Set<string>(TOPIC_CATALOG.map((t) => t.id));
  for (const id of peekActiveExtraTopicIds()) set.add(id);
  return set;
}

function isAllowedTopic(id: string): boolean {
  return isKnownTopicId(id) || peekActiveExtraTopicIds().has(id);
}

function allowedFeelingIds(): Set<string> {
  const active = peekActiveFeelingIds();
  if (active.size > 0) return new Set(active);
  return new Set(ALLOWED_EMOTIONS);
}

async function automatedPickForUtcDay(
  dayUtc: string,
  windowDays: number,
  closeRunnerUpGap: number,
): Promise<{
  pick: DailyTopicPickResult;
  counts: { byTopic: CountMap; byFeeling: CountMap };
}> {
  const counts = await fetchMomentUploadCounts(windowDays);
  const prevDay = previousUtcDateKey(dayUtc);
  const cachedYesterday = await readAutomationCacheDay(prevDay);
  const previousTopicId = cachedYesterday?.topicId ?? null;

  const pick = pickDailyFromUploadCounts({
    byTopic: counts.byTopic,
    byFeeling: counts.byFeeling,
    allowedTopicIds: allowedTopicIds(),
    allowedFeelingIds: allowedFeelingIds(),
    previousTopicId,
    closeRunnerUpGap,
  });

  const topicId =
    pick.topicId && isAllowedTopic(pick.topicId) ? pick.topicId : null;
  const feelingId = pick.feelingId
    ? normalizeEmotion(pick.feelingId)
    : null;

  const resolved: DailyTopicPickResult = {
    topicId,
    feelingId,
    hasUploadData: pick.hasUploadData && !!(topicId || feelingId),
  };

  if (resolved.hasUploadData && topicId) {
    await writeAutomationCacheDay(dayUtc, topicId, feelingId);
  }

  return {
    pick: resolved,
    counts: { byTopic: counts.byTopic, byFeeling: counts.byFeeling },
  };
}

function previousUtcDateKey(dayUtc: string): string {
  const [y, m, d] = dayUtc.split("-").map((x) => Number(x));
  const ms = Date.UTC(y!, m! - 1, d!) - 86_400_000;
  return utcDateKey(ms);
}

function labelForTopic(
  id: string | null,
  extras?: { topics: readonly { id: string; label: string }[] },
): string | null {
  if (!id) return null;
  return (
    topicCatalogLabel(id) ??
    extras?.topics.find((t) => t.id === id)?.label ??
    null
  );
}

function buildTodaySummary(input: {
  source: DailyTopicEffectiveSource;
  topicLabel: string | null;
  feelingLabel: string | null;
  windowDays: number;
}): string {
  const topic = input.topicLabel ?? "—";
  const feeling = input.feelingLabel;
  const topicFeeling =
    feeling != null ? `${topic} / ${feeling}` : topic;
  if (input.source === "manual") {
    return `Today: ${topicFeeling} (manual override)`;
  }
  if (input.source === "auto") {
    return `Today: ${topicFeeling} (auto, from ${input.windowDays}-day uploads)`;
  }
  return `Today: UTC rotation on clients (no override, no upload pick)`;
}

export async function resolveDailyTopicPublic(
  now: Date | number = Date.now(),
): Promise<DailyTopicPublicResolved> {
  const admin = await getDailyTopicOverrideAdmin();
  const automationEnabled = isDailyTopicAutomationEnabled(now);
  const cfg = readDailyTopicAutomationConfig(now);

  if (admin.overrideTopicId) {
    return {
      overrideTopicId: admin.overrideTopicId,
      automatedTopicId: null,
      automatedFeelingId: null,
      automationEnabled,
    };
  }

  if (!automationEnabled) {
    return {
      overrideTopicId: null,
      automatedTopicId: null,
      automatedFeelingId: null,
      automationEnabled: false,
    };
  }

  try {
    const { pick } = await automatedPickForUtcDay(
      utcDateKey(now),
      cfg.windowDays,
      cfg.closeRunnerUpGap,
    );
    if (!pick.hasUploadData || !pick.topicId) {
      return {
        overrideTopicId: null,
        automatedTopicId: null,
        automatedFeelingId: null,
        automationEnabled: true,
      };
    }
    return {
      overrideTopicId: null,
      automatedTopicId: pick.topicId,
      automatedFeelingId: pick.feelingId,
      automationEnabled: true,
    };
  } catch {
    return {
      overrideTopicId: null,
      automatedTopicId: null,
      automatedFeelingId: null,
      automationEnabled: true,
    };
  }
}

export async function resolveDailyTopicAdmin(
  now: Date | number = Date.now(),
): Promise<DailyTopicAdminResolved> {
  const base = await getDailyTopicOverrideAdmin();
  const automationEnabled = isDailyTopicAutomationEnabled(now);
  const cfg = readDailyTopicAutomationConfig(now);
  let effectiveSource: DailyTopicEffectiveSource = "utc";
  let automatedTopicId: string | null = null;
  let automatedFeelingId: string | null = null;
  let uploadCountsByTopic: CountMap = {};
  let uploadCountsByFeeling: CountMap = {};

  if (base.overrideTopicId) {
    effectiveSource = "manual";
  } else if (automationEnabled) {
    try {
      const { pick, counts } = await automatedPickForUtcDay(
        utcDateKey(now),
        cfg.windowDays,
        cfg.closeRunnerUpGap,
      );
      uploadCountsByTopic = counts.byTopic;
      uploadCountsByFeeling = counts.byFeeling;
      if (pick.hasUploadData && pick.topicId) {
        effectiveSource = "auto";
        automatedTopicId = pick.topicId;
        automatedFeelingId = pick.feelingId;
      }
    } catch {
      // Dashboard still renders override controls; summary falls back to UTC.
    }
  }

  const effectiveTopicId =
    base.overrideTopicId ?? automatedTopicId;
  const effectiveTopicLabel = labelForTopic(effectiveTopicId, base);
  const effectiveFeelingId =
    effectiveSource === "auto" ? automatedFeelingId : null;
  const effectiveFeelingLabel = emotionCatalogLabel(effectiveFeelingId);

  return {
    ...base,
    effectiveSource,
    effectiveTopicId,
    effectiveTopicLabel,
    effectiveFeelingId,
    effectiveFeelingLabel,
    automatedTopicId,
    automatedFeelingId,
    automationEnabled,
    automationWindowDays: cfg.windowDays,
    uploadCountsByTopic,
    uploadCountsByFeeling,
    todaySummary: buildTodaySummary({
      source: effectiveSource,
      topicLabel: effectiveTopicLabel,
      feelingLabel: effectiveFeelingLabel,
      windowDays: cfg.windowDays,
    }),
  };
}