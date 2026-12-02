import { emotionDisplayLabel } from "../data/emotions";
import { topicDisplayLabel } from "../data/topics";

/** Calm feeling · topic copy — never includes place. */
export function photoMetaChipText(opts: {
  emotion?: string | null;
  topic?: string | null;
  label?: string | null;
}): string | null {
  const feeling = emotionDisplayLabel(opts.emotion);
  const topicLabel = topicDisplayLabel(opts.topic);
  const parts = [opts.label, feeling, topicLabel].filter(Boolean);
  return parts.length > 0 ? parts.join(" · ") : null;
}
