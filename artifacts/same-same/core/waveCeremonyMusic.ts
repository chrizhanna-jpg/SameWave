/**
 * Ceremony feeling-song order for the two-photo Wave screen.
 * Top photo plays first; the other side follows when the first ends.
 * Missing clips are skipped — never overlap (playClip is single-active).
 */
import type { ClipSource } from "@/device/sound";

export type CeremonySide = "mine" | "theirs";

export type CeremonyClip = {
  side: CeremonySide;
  source: ClipSource;
};

/** Top slot is `wave.mine` today; keep the helper order-aware if that changes. */
export function ceremonyClipOrder(topSide: CeremonySide): CeremonySide[] {
  return topSide === "mine" ? ["mine", "theirs"] : ["theirs", "mine"];
}

/**
 * Build the autoplay queue: top side first, then the other, omitting nulls.
 */
export function ceremonyAutoplayClips(opts: {
  topSide: CeremonySide;
  mine: ClipSource | null;
  theirs: ClipSource | null;
}): CeremonyClip[] {
  const out: CeremonyClip[] = [];
  for (const side of ceremonyClipOrder(opts.topSide)) {
    const source = side === "mine" ? opts.mine : opts.theirs;
    if (source == null) continue;
    out.push({ side, source });
  }
  return out;
}

/**
 * After clip `index` finishes (or errors), the next index to play.
 * Returns null when the sequence is done.
 */
export function nextCeremonyClipIndex(
  clips: readonly CeremonyClip[],
  finishedIndex: number,
): number | null {
  const next = finishedIndex + 1;
  if (next < 0 || next >= clips.length) return null;
  return next;
}
