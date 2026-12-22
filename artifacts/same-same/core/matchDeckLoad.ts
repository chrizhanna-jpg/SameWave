/**
 * Build 88 — Skip must not reload the Match deck, and the first
 * /photos/candidates request stays small.
 *
 * The live Render server (main) clamps `?limit=` with:
 *   Math.min(Math.max(parseInt(limit ?? "24") || 24, 1), 50)
 * so a first batch of 8 is honored without a server deploy.
 */

export const BUILD_88_NO_SKIP_RELOAD_MARKER =
  "samewave-build-88-no-skip-reload-fast-first-batch";

/** First paint. 8/50 of the old ~3.4 MB page is about 550 KB. */
export const MATCH_FIRST_BATCH_LIMIT = 8;
/** Rest of the previous 50-card page, fetched after the deck is on screen. */
export const MATCH_BACKGROUND_BATCH_LIMIT = 42;
/** Silent top-up when this many cards (including the current one) remain. */
export const MATCH_TOP_UP_REMAINING = 3;

export type MatchDeckLoad = "loading" | "ready" | "empty" | "error";

/** Same clamp as GET /photos/candidates on main. */
export function serverCandidateLimit(raw: unknown): number {
  return Math.min(Math.max(parseInt(String(raw ?? "24"), 10) || 24, 1), 50);
}

export function shouldStartForegroundFetch(input: {
  myPhotoId: string;
  fetchedForPhotoId: string | null;
  inFlightPhotoId: string | null;
  retry: boolean;
}): boolean {
  if (!input.myPhotoId) return false;
  if (input.retry) return true;
  if (input.inFlightPhotoId === input.myPhotoId) return false;
  if (input.fetchedForPhotoId === input.myPhotoId) return false;
  return true;
}

export function cardsRemaining(deckLength: number, index: number): number {
  return Math.max(0, deckLength - index);
}

export function shouldTopUpDeck(input: {
  load: MatchDeckLoad;
  deckLength: number;
  index: number;
  backgroundInFlight: boolean;
}): boolean {
  if (input.backgroundInFlight) return false;
  if (input.load !== "ready") return false;
  if (input.deckLength === 0) return false;
  return cardsRemaining(input.deckLength, input.index) <= MATCH_TOP_UP_REMAINING;
}

export function appendUniqueCandidates<T extends { id: string }>(
  deck: readonly T[],
  incoming: readonly T[],
): T[] {
  if (incoming.length === 0) return deck as T[];
  const seen = new Set(deck.map((card) => card.id));
  const extra = incoming.filter((card) => card.id && !seen.has(card.id));
  return extra.length === 0 ? (deck as T[]) : [...deck, ...extra];
}

/** Buttons show only when the deck is ready, a card is on screen, and the pass timer has revealed them. */
export function matchShowActions(input: {
  load: MatchDeckLoad;
  hasCandidate: boolean;
  actionsRevealed: boolean;
}): boolean {
  const empty = input.load === "empty" || (input.load === "ready" && !input.hasCandidate);
  return input.load === "ready" && !empty && input.actionsRevealed;
}
