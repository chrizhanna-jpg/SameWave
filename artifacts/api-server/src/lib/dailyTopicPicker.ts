/**
 * Pure picker: rank Moments uploads by topic and by feeling, with tie-break and
 * optional anti-repeat against yesterday's automated topic.
 */
export type CountMap = Readonly<Record<string, number>>;

export type DailyTopicPickInput = {
  byTopic: CountMap;
  byFeeling: CountMap;
  /** Topic id chosen for the previous UTC day (automated path). */
  previousTopicId?: string | null;
  closeRunnerUpGap?: number;
  /** Allowed topic ids — counts outside this set are ignored. */
  allowedTopicIds?: ReadonlySet<string>;
  /** Allowed feeling ids — counts outside this set are ignored. */
  allowedFeelingIds?: ReadonlySet<string>;
};

export type DailyTopicPickResult = {
  topicId: string | null;
  feelingId: string | null;
  hasUploadData: boolean;
};

export type RankedEntry = { id: string; count: number };

/** Deterministic rank: higher count first, then lexicographic id. */
export function rankCounts(
  counts: CountMap,
  allowed?: ReadonlySet<string>,
): RankedEntry[] {
  const entries: RankedEntry[] = [];
  for (const [id, raw] of Object.entries(counts)) {
    const count = Number(raw);
    if (!Number.isFinite(count) || count <= 0) continue;
    const trimmed = id.trim();
    if (!trimmed) continue;
    if (allowed && !allowed.has(trimmed)) continue;
    entries.push({ id: trimmed, count: Math.floor(count) });
  }
  entries.sort((a, b) => b.count - a.count || a.id.localeCompare(b.id));
  return entries;
}

/**
 * Pick the leader, unless it repeats `previousTopicId` and the runner-up is
 * "close" (within `closeRunnerUpGap` uploads of the leader).
 */
export function pickTopicId(
  ranked: readonly RankedEntry[],
  options?: {
    previousTopicId?: string | null;
    closeRunnerUpGap?: number;
  },
): string | null {
  if (ranked.length === 0) return null;
  const gap = options?.closeRunnerUpGap ?? 1;
  const prev = options?.previousTopicId?.trim() || null;
  const top = ranked[0]!;
  if (!prev || top.id !== prev || ranked.length < 2) return top.id;
  const runner = ranked[1]!;
  if (top.count - runner.count <= gap) return runner.id;
  return top.id;
}

export function pickDailyFromUploadCounts(
  input: DailyTopicPickInput,
): DailyTopicPickResult {
  const topicRanked = rankCounts(input.byTopic, input.allowedTopicIds);
  const feelingRanked = rankCounts(input.byFeeling, input.allowedFeelingIds);
  const hasUploadData = topicRanked.length > 0 || feelingRanked.length > 0;
  const topicId = pickTopicId(topicRanked, {
    previousTopicId: input.previousTopicId,
    closeRunnerUpGap: input.closeRunnerUpGap,
  });
  const feelingId = feelingRanked[0]?.id ?? null;
  return { topicId, feelingId, hasUploadData };
}