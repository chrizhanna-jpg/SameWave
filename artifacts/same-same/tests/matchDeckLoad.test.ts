/**
 * Build 88: Skip must not reload /photos/candidates, and the first batch stays small.
 * Executable deck-session transitions — the same decisions match.tsx calls.
 */
import assert from "node:assert/strict";
import { test } from "node:test";

import {
  BUILD_88_NO_SKIP_RELOAD_MARKER,
  MATCH_BACKGROUND_BATCH_LIMIT,
  MATCH_FIRST_BATCH_LIMIT,
  MATCH_TOP_UP_REMAINING,
  appendUniqueCandidates,
  cardsRemaining,
  matchShowActions,
  serverCandidateLimit,
  shouldStartForegroundFetch,
  shouldTopUpDeck,
  type MatchDeckLoad,
} from "../core/matchDeckLoad";
import {
  MATCH_PASS_ACTIONS_REVEAL_MS,
  hideMatchPassActionsOnSkip,
  revealMatchPassActionsOnMorph,
} from "../core/matchPassActions";

type Card = { id: string };
type Call = { kind: "foreground" | "background"; limit: number; excludeIds: string[] };

type Session = {
  myPhotoId: string;
  load: MatchDeckLoad;
  deck: Card[];
  index: number;
  offeredIds: string[];
  fetchedFor: string | null;
  inFlight: string | null;
  calls: Call[];
};

function openForeground(session: Session): void {
  const start = shouldStartForegroundFetch({
    myPhotoId: session.myPhotoId,
    fetchedForPhotoId: session.fetchedFor,
    inFlightPhotoId: session.inFlight,
    retry: false,
  });
  if (!start) return;
  session.inFlight = session.myPhotoId;
  session.load = "loading";
  session.calls.push({
    kind: "foreground",
    limit: MATCH_FIRST_BATCH_LIMIT,
    excludeIds: [...session.offeredIds],
  });
}

function receiveForeground(session: Session, cards: Card[]): void {
  session.deck = cards;
  session.index = 0;
  session.load = cards.length === 0 ? "empty" : "ready";
  session.fetchedFor = session.myPhotoId;
  session.inFlight = null;
}

function receiveBackground(session: Session, cards: Card[], limit: number): void {
  const index = session.index;
  const load = session.load;
  const known = session.deck.map((card) => card.id);
  session.calls.push({
    kind: "background",
    limit,
    excludeIds: [...session.offeredIds, ...known],
  });
  session.deck = appendUniqueCandidates(session.deck, cards);
  session.index = index;
  if (load !== "loading") session.load = cards.length > 0 && load === "empty" ? "ready" : load;
}

/** Same mutation as AppState.recordMatchSeen — offeredIds grow, deck load does not. */
function recordMatchSeen(session: Session, ids: readonly string[]): void {
  session.offeredIds = [...new Set([...session.offeredIds, ...ids])];
  openForeground(session);
}

test("initial open is one small foreground request, then a silent unique append", () => {
  assert.equal(BUILD_88_NO_SKIP_RELOAD_MARKER, "samewave-build-88-no-skip-reload-fast-first-batch");
  assert.ok(MATCH_FIRST_BATCH_LIMIT <= 12);
  assert.equal(serverCandidateLimit(String(MATCH_FIRST_BATCH_LIMIT)), MATCH_FIRST_BATCH_LIMIT);
  assert.equal(serverCandidateLimit("100"), 50);

  const session: Session = {
    myPhotoId: "mine",
    load: "loading",
    deck: [],
    index: 0,
    offeredIds: [],
    fetchedFor: null,
    inFlight: null,
    calls: [],
  };
  openForeground(session);
  openForeground(session);
  assert.equal(session.calls.filter((call) => call.kind === "foreground").length, 1);
  assert.equal(session.calls[0]?.limit, MATCH_FIRST_BATCH_LIMIT);

  const first = ["a", "b", "c", "d", "e", "f", "g", "h"].map((id) => ({ id }));
  receiveForeground(session, first);
  assert.equal(session.load, "ready");
  assert.equal(session.index, 0);

  receiveBackground(
    session,
    [{ id: "h" }, { id: "i" }, { id: "j" }],
    MATCH_BACKGROUND_BATCH_LIMIT,
  );
  assert.deepEqual(
    session.deck.map((card) => card.id),
    ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j"],
  );
  assert.equal(session.index, 0);
  assert.equal(session.load, "ready");
  assert.equal(session.calls.filter((call) => call.kind === "foreground").length, 1);
  assert.ok(session.calls[1]?.excludeIds.includes("h"));
});

test("Skip / recordMatchSeen triggers no extra candidates call and buttons return within 500ms", () => {
  const session: Session = {
    myPhotoId: "mine",
    load: "ready",
    deck: ["a", "b", "c", "d", "e", "f", "g", "h"].map((id) => ({ id })),
    index: 0,
    offeredIds: [],
    fetchedFor: "mine",
    inFlight: null,
    calls: [],
  };
  const before = session.calls.length;
  recordMatchSeen(session, [session.deck[session.index]!.id]);
  session.index += 1;
  assert.equal(session.calls.length, before);
  assert.deepEqual(session.offeredIds, ["a"]);
  assert.equal(session.load, "ready");
  assert.equal(session.index, 1);

  const hidden = hideMatchPassActionsOnSkip(0);
  const shown = revealMatchPassActionsOnMorph(hidden);
  assert.equal(MATCH_PASS_ACTIONS_REVEAL_MS <= 500, true);
  assert.equal(
    matchShowActions({
      load: session.load,
      hasCandidate: session.index < session.deck.length,
      actionsRevealed: shown.visible,
    }),
    true,
  );
  assert.equal(cardsRemaining(session.deck.length, session.index) > MATCH_TOP_UP_REMAINING, true);
  assert.equal(
    shouldTopUpDeck({
      load: session.load,
      deckLength: session.deck.length,
      index: session.index,
      backgroundInFlight: false,
    }),
    false,
  );
});

test("near the end of the deck, background top-up appends without resetting index or load", () => {
  const session: Session = {
    myPhotoId: "mine",
    load: "ready",
    deck: ["a", "b", "c", "d"].map((id) => ({ id })),
    index: 1,
    offeredIds: ["a"],
    fetchedFor: "mine",
    inFlight: null,
    calls: [],
  };
  assert.equal(cardsRemaining(session.deck.length, session.index), 3);
  assert.equal(
    shouldTopUpDeck({
      load: session.load,
      deckLength: session.deck.length,
      index: session.index,
      backgroundInFlight: false,
    }),
    true,
  );
  receiveBackground(session, [{ id: "d" }, { id: "e" }], 50);
  assert.equal(session.index, 1);
  assert.equal(session.load, "ready");
  assert.deepEqual(
    session.deck.map((card) => card.id),
    ["a", "b", "c", "d", "e"],
  );
  assert.equal(session.calls.filter((call) => call.kind === "foreground").length, 0);
});
