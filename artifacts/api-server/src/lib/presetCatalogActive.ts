/** Mutable active-id sets for catalog extras (avoids circular imports). */

let activeExtraEmotions = new Set<string>();
let activeExtraTopics = new Set<string>();

export function setActiveExtraEmotions(ids: Iterable<string>): void {
  activeExtraEmotions = new Set(ids);
}

export function setActiveExtraTopics(ids: Iterable<string>): void {
  activeExtraTopics = new Set(ids);
}

export function peekActiveExtraEmotionIds(): ReadonlySet<string> {
  return activeExtraEmotions;
}

export function peekActiveExtraTopicIds(): ReadonlySet<string> {
  return activeExtraTopics;
}
