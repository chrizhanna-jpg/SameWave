export type TopicPushSendRecord = {
  sentAt: string;
  title: string;
  body: string;
  topicLabel: string;
  tokenCount: number;
  userCount: number;
};

const MAX_RECENT = 10;
const recentSends: TopicPushSendRecord[] = [];

export function recordTopicPushSend(entry: TopicPushSendRecord): void {
  recentSends.unshift(entry);
  if (recentSends.length > MAX_RECENT) {
    recentSends.length = MAX_RECENT;
  }
}

export function listRecentTopicPushSends(): readonly TopicPushSendRecord[] {
  return recentSends;
}

/** Test helper — clear in-memory send history. */
export function resetTopicPushRecentForTests(): void {
  recentSends.length = 0;
}