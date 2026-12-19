import { emotionFor } from "@/data/emotions";
import { topicFor } from "@/data/topics";

export type IdeaChip = {
  /** Shown on the chip, e.g. "Happy · Birthday". */
  label: string;
  emotionId: string;
  topicId: string;
};

const CANDIDATES: readonly IdeaChip[] = [
  { label: "Happy · Birthday", emotionId: "joy", topicId: "birthday" },
  { label: "Scared · First day", emotionId: "scared", topicId: "study" },
  { label: "Cosy · Coffee", emotionId: "calm", topicId: "coffee" },
  { label: "Calm · Night in", emotionId: "calm", topicId: "night" },
  { label: "Wonder · Travel", emotionId: "wonder", topicId: "travel" },
  { label: "Joy · Sunrise", emotionId: "joy", topicId: "sunrise" },
  { label: "Love · Family", emotionId: "love", topicId: "family" },
  { label: "Hope · Work", emotionId: "hope", topicId: "work" },
];

/** Chips whose feeling and topic exist in the live catalog (built-ins + server extras). */
export function liveIdeaChips(): IdeaChip[] {
  const out: IdeaChip[] = [];
  for (const chip of CANDIDATES) {
    if (!emotionFor(chip.emotionId)?.id) continue;
    if (!topicFor(chip.topicId)?.id) continue;
    out.push(chip);
  }
  return out;
}