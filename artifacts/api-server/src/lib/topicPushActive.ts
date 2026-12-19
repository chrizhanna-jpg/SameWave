import { topicCatalogLabel } from "../data/topicCatalog";
import { resolveDailyTopicAdmin } from "./dailyTopicResolve";
import { utcDailyTopicFor } from "./utcDailyTopic";

export type ActiveTopicRef = { id: string; label: string };

export async function resolveActiveTopicForPush(
  now: Date | number = Date.now(),
): Promise<ActiveTopicRef> {
  const admin = await resolveDailyTopicAdmin(now);
  if (admin.effectiveTopicId) {
    const label =
      admin.effectiveTopicLabel ??
      topicCatalogLabel(admin.effectiveTopicId) ??
      admin.effectiveTopicId;
    return { id: admin.effectiveTopicId, label };
  }
  return utcDailyTopicFor(now);
}