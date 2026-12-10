import assert from "node:assert/strict";
import { test } from "node:test";

import { combinedMatchScore, emotionTopicScore, MATCH_WEIGHTS } from "../core/matchScore";
import { selectReachTargets } from "../core/reach";
import type { Candidate } from "../core/types";
import { defaultMusicForEmotion, EMOTION_TO_MUSIC } from "../data/emotionMusic";
import {
  EMOTION_IDS,
  EMOTIONS,
  emotionAffinity,
  emotionFor,
  filterEmotions,
  POPULAR_EMOTIONS,
  SUGGESTION_LIMIT as EMOTION_SUGGESTION_LIMIT,
} from "../data/emotions";
import {
  encodeTopicSuggestion,
  filterTopics,
  isTopicSuggestion,
  POPULAR_TOPICS,
  setPromotedTopicsCache,
  SOMETHING_ELSE_ID,
  SUGGESTION_LIMIT as TOPIC_SUGGESTION_LIMIT,
  TOPICS,
  topicAffinity,
  topicDisplayLabel,
  topicFor,
  topicSuggestionLabel,
} from "../data/topics";
import { VIBES } from "../data/vibes";

/** Mirror of artifacts/api-server/src/lib/allowedMusicGenres.ts — keep in sync. */
const SERVER_MUSIC_GENRES = new Set([
  "joy",
  "overjoyed",
  "elated",
  "amusement",
  "cheers",
  "yum",
  "love",
  "caring",
  "romance",
  "gratitude",
  "pride",
  "hope",
  "wonder",
  "fascinated",
  "beautiful",
  "weird",
  "calm",
  "content",
  "chilling",
  "relaxed",
  "tired",
  "nostalgia",
  "longing",
  "sad",
  "heartbroken",
  "lonely",
  "grief",
  "fear",
  "scared",
  "afraid",
  "anger",
  "stress",
  "passion",
]);

/** Mirror of artifacts/api-server/src/lib/allowedEmotions.ts — keep in sync. */
const SERVER_EMOTIONS = new Set([
  "joy",
  "fun",
  "overjoyed",
  "love",
  "caring",
  "romance",
  "passion",
  "hope",
  "gratitude",
  "pride",
  "wonder",
  "awe",
  "calm",
  "relaxing",
  "rest",
  "tired",
  "sad",
  "lonely",
  "grief",
  "heartbroken",
  "longing",
  "scared",
  "anger",
  "stress",
  "stressful",
  "intense",
  "fear",
  "weird",
  "curious",
  "beautiful",
  "celebrating",
  "laughing",
]);

test("every picker emotion is persisted as photos.emotion", () => {
  for (const id of EMOTION_IDS) {
    assert.ok(SERVER_EMOTIONS.has(id), `emotion whitelist missing ${id}`);
  }
  assert.deepEqual([...SERVER_EMOTIONS].sort(), [...EMOTION_IDS].sort());
  assert.equal(new Set(EMOTION_IDS).size, EMOTION_IDS.length);
  // Chris's 18 + Calm + Grateful + Wonder(awe) + Tired + Relaxing + Rest
  // + Stressful + Intense + Weird + Fun + Celebrating + Laughing
  assert.ok(EMOTIONS.length >= 23 && EMOTIONS.length <= 32);
  assert.ok(EMOTIONS.some((e) => e.label === "Calm" && e.id === "calm"));
  assert.ok(EMOTIONS.some((e) => e.label === "Grateful" && e.id === "gratitude"));
  assert.ok(EMOTIONS.some((e) => e.label === "Surprised" && e.id === "wonder"));
  assert.ok(EMOTIONS.some((e) => e.label === "Wonder" && e.id === "awe"));
  assert.ok(EMOTIONS.some((e) => e.label === "Weird" && e.id === "weird"));
  assert.ok(EMOTIONS.some((e) => e.label === "Curious" && e.id === "curious"));
  assert.ok(EMOTIONS.some((e) => e.label === "Beautiful" && e.id === "beautiful"));
  assert.ok(EMOTIONS.some((e) => e.label === "Celebrating" && e.id === "celebrating"));
  assert.ok(EMOTIONS.some((e) => e.label === "Laughing" && e.id === "laughing"));
  assert.ok(EMOTIONS.some((e) => e.label === "Tired" && e.id === "tired"));
  assert.ok(EMOTIONS.some((e) => e.label === "Relaxing" && e.id === "relaxing"));
  assert.ok(EMOTIONS.some((e) => e.label === "Rest" && e.id === "rest"));
  assert.ok(EMOTIONS.some((e) => e.label === "Stressful" && e.id === "stressful"));
  assert.ok(EMOTIONS.some((e) => e.label === "Intense" && e.id === "intense"));
  // Surprised → Wonder → Weird; Calm → Relaxing → Rest → Tired.
  const wonderIdx = EMOTIONS.findIndex((e) => e.id === "wonder");
  assert.equal(EMOTIONS[wonderIdx + 1]?.id, "awe");
  assert.equal(EMOTIONS[wonderIdx + 2]?.id, "beautiful");
  assert.equal(EMOTIONS[wonderIdx + 3]?.id, "curious");
  assert.equal(EMOTIONS[wonderIdx + 4]?.id, "weird");
  const calmIdx = EMOTIONS.findIndex((e) => e.id === "calm");
  assert.equal(EMOTIONS[calmIdx + 1]?.id, "relaxing");
  assert.equal(EMOTIONS[calmIdx + 2]?.id, "rest");
  assert.equal(EMOTIONS[calmIdx + 3]?.id, "tired");
  assert.equal(EMOTIONS[EMOTIONS.findIndex((e) => e.id === "passion") + 1]?.id, "intense");
  assert.equal(EMOTIONS[EMOTIONS.findIndex((e) => e.id === "stress") + 1]?.id, "stressful");
});

test("music-only vibe ids are not treated as Feeling ids", () => {
  for (const vibeOnly of ["chilling", "cheers", "content", "nostalgia", "elated"]) {
    assert.equal(SERVER_EMOTIONS.has(vibeOnly), false);
    assert.ok(SERVER_MUSIC_GENRES.has(vibeOnly), vibeOnly);
  }
});

test("every emotion maps to a library mood that exists in vibes", () => {
  const vibeIds = new Set(VIBES.map((v) => v.id));
  for (const id of EMOTION_IDS) {
    const mood = defaultMusicForEmotion(id);
    assert.equal(mood, EMOTION_TO_MUSIC[id]);
    assert.ok(mood && vibeIds.has(mood), id);
    assert.ok(SERVER_MUSIC_GENRES.has(mood), `default song for ${id} must be a musicGenre`);
  }
  assert.equal(defaultMusicForEmotion(null), null);
  // Feeling Wonder (awe) defaults to the Wonder music vibe — not a new vibe id.
  assert.equal(defaultMusicForEmotion("awe"), "wonder");
  assert.equal(EMOTION_TO_MUSIC.awe, "wonder");
  // Tired uses the existing gentle Tired vibe (identity).
  assert.equal(defaultMusicForEmotion("tired"), "tired");
  assert.equal(EMOTION_TO_MUSIC.tired, "tired");
  // Feeling Relaxing defaults to the Relaxed music vibe.
  assert.equal(defaultMusicForEmotion("relaxing"), "relaxed");
  assert.equal(EMOTION_TO_MUSIC.relaxing, "relaxed");
  // Feeling Rest defaults to the Content music vibe.
  assert.equal(defaultMusicForEmotion("rest"), "content");
  assert.equal(EMOTION_TO_MUSIC.rest, "content");
  assert.equal(defaultMusicForEmotion("stressful"), "stress");
  assert.equal(EMOTION_TO_MUSIC.stressful, "stress");
  assert.equal(defaultMusicForEmotion("intense"), "passion");
  assert.equal(EMOTION_TO_MUSIC.intense, "passion");
  assert.equal(defaultMusicForEmotion("weird"), "weird");
  assert.equal(EMOTION_TO_MUSIC.weird, "weird");
  assert.equal(defaultMusicForEmotion("curious"), "fascinated");
  assert.equal(EMOTION_TO_MUSIC.curious, "fascinated");
  assert.equal(defaultMusicForEmotion("beautiful"), "beautiful");
  assert.equal(EMOTION_TO_MUSIC.beautiful, "beautiful");
});

test("related emotions score partially, exact emotions score fully", () => {
  assert.equal(emotionAffinity("joy", "joy"), 1);
  assert.ok(emotionAffinity("joy", "hope") > 0 && emotionAffinity("joy", "hope") < 1);
  assert.equal(emotionAffinity("joy", "anger"), 0);
  assert.equal(emotionFor("nope"), null);
  assert.equal(emotionFor("joy")?.label, "Happy");
  assert.equal(emotionFor("awe")?.label, "Wonder");
  assert.equal(emotionFor("wonder")?.label, "Surprised");
  assert.equal(emotionFor("tired")?.label, "Tired");
  for (const related of ["joy", "overjoyed", "hope", "calm", "wonder"] as const) {
    assert.equal(emotionAffinity("awe", related), 0.45, related);
  }
  assert.equal(emotionAffinity("awe", "fear"), 0);
  assert.equal(emotionAffinity("awe", "scared"), 0);
  for (const related of ["calm", "stress", "sad", "lonely"] as const) {
    assert.equal(emotionAffinity("tired", related), 0.45, related);
    assert.ok(emotionFor(related)?.related.includes("tired"), `${related} ↔ tired`);
  }
});

test("empty Feeling type-ahead stays empty; Topic browse is home & garden", () => {
  assert.deepEqual(filterEmotions(""), []);
  assert.equal(filterEmotions("h").length, EMOTION_SUGGESTION_LIMIT);
  assert.ok(POPULAR_EMOTIONS.length === EMOTION_SUGGESTION_LIMIT);
  // Topics: empty query returns the home & garden browse list (not family/friends).
  const browse = filterTopics("", POPULAR_TOPICS.length);
  assert.equal(browse.length, POPULAR_TOPICS.length);
  assert.deepEqual(
    browse.map((t) => t.id),
    [...POPULAR_TOPICS],
  );
  assert.equal(filterTopics("a").length, TOPIC_SUGGESTION_LIMIT);
});

test("type-ahead matches descriptions and aliases", () => {
  assert.ok(filterTopics("blood")[0]?.id === "family");
  assert.ok(filterTopics("mum").some((t) => t.id === "family"));
  assert.ok(filterEmotions("peaceful").some((e) => e.id === "calm"));
  assert.ok(filterEmotions("glad").some((e) => e.id === "joy"));
  assert.ok(filterEmotions("bright good mood").some((e) => e.id === "joy"));
  assert.equal(emotionFor("tired")?.description, "Worn out, low on energy");
  assert.ok(filterEmotions("sleepy").some((e) => e.id === "tired"));
  assert.ok(filterEmotions("exhausted").some((e) => e.id === "tired"));
  assert.ok(filterEmotions("worn out").some((e) => e.id === "tired"));
  assert.ok(filterEmotions("low on energy").some((e) => e.id === "tired"));
  // Descriptions stay in data for synonym/search scoring, not as UI lines.
  assert.ok(filterTopics("cof")[0]?.description.length);
  assert.ok(filterEmotions("cal")[0]?.description.length);
});

test("Topics are everyday moments with type-ahead aliases", () => {
  // Baseline on this branch was 68; lean broad additions keep matching dense.
  assert.equal(TOPICS.length, 101);
  assert.ok(TOPICS.every((t) => t.description.length > 0 && t.id.length > 0));
  assert.equal(filterTopics("dog")[0]?.id, "dogs");
  assert.ok(filterTopics("bea").some((t) => t.id === "beach"));
  assert.ok(filterTopics("hol").some((t) => t.id === "holiday"));
  assert.equal(filterTopics("christmas")[0]?.id, "christmas_holidays");
  assert.ok(filterTopics("road").some((t) => t.id === "roadtrip"));
  assert.ok(filterTopics("din").some((t) => t.id === "dinner"));
  assert.ok(filterTopics("cof").some((t) => t.id === "coffee"));
  assert.equal(topicFor("coffee")?.label, "Coffee & tea");
  assert.ok(filterTopics("cuppa").some((t) => t.id === "coffee"));
  assert.ok(filterTopics("tea").some((t) => t.id === "coffee"));
  assert.ok(filterTopics("brew").some((t) => t.id === "coffee"));
  assert.ok(filterTopics("latte").some((t) => t.id === "coffee"));
  assert.ok(filterTopics("pic").some((t) => t.id === "picnic"));
  assert.ok(filterTopics("camp").some((t) => t.id === "camping"));
  assert.ok(filterTopics("nat").some((t) => t.id === "nature"));
  assert.ok(filterTopics("bakery").some((t) => t.id === "treat"));
  assert.ok(filterTopics("library").some((t) => t.id === "reading"));
  assert.ok(filterTopics("books").some((t) => t.id === "books"));
  assert.equal(topicFor("books")?.label, "Books");
  assert.equal(topicAffinity("pets", "pets"), 1);
  assert.equal(topicAffinity("dogs", "pets"), 0.45);
  assert.equal(topicAffinity("birds", "nature"), 0.45);
  assert.equal(topicAffinity("pets", "dinner"), 0);
});

test("type-ahead never invents a custom Feeling or Topic", () => {
  const nonsense = "zzzxqwv";
  const topics = filterTopics(nonsense);
  const emotions = filterEmotions(nonsense);
  assert.equal(topics.length, TOPIC_SUGGESTION_LIMIT);
  assert.equal(emotions.length, EMOTION_SUGGESTION_LIMIT);
  for (const topic of topics) {
    assert.ok(TOPICS.some((t) => t.id === topic.id));
  }
  for (const emotion of emotions) {
    assert.ok(EMOTIONS.some((e) => e.id === emotion.id));
  }
  // Free-text query strings are never themselves a saved id.
  assert.equal(topicFor(nonsense), null);
  assert.equal(emotionFor(nonsense), null);
});

test("Something else free-text never matches and is not an official Topic", () => {
  const suggestion = encodeTopicSuggestion("Midnight scrapbooking");
  assert.ok(suggestion.startsWith("s:"));
  assert.equal(isTopicSuggestion(suggestion), true);
  assert.equal(topicSuggestionLabel(suggestion), "Midnight scrapbooking");
  assert.equal(topicDisplayLabel(suggestion), "Midnight scrapbooking");
  assert.equal(topicFor(suggestion), null);
  assert.equal(topicFor(SOMETHING_ELSE_ID), null);
  assert.equal(topicAffinity(suggestion, suggestion), 0);
  assert.equal(topicAffinity(suggestion, "pets"), 0);
  assert.equal(topicAffinity("pets", suggestion), 0);
  // Official same-id still matches.
  assert.equal(topicAffinity("pets", "pets"), 1);
  assert.equal(topicAffinity("pets", "dogs"), 0.45);
});

test("promoted Topics join the official list and then match", () => {
  setPromotedTopicsCache([]);
  assert.equal(topicFor("midnightscrapbooking"), null);
  setPromotedTopicsCache([
    {
      id: "midnightscrapbooking",
      label: "Midnight scrapbooking",
      description: "Community topic — promoted from Something else",
      aliases: [],
    },
  ]);
  try {
    assert.equal(topicFor("midnightscrapbooking")?.label, "Midnight scrapbooking");
    assert.equal(topicAffinity("midnightscrapbooking", "midnightscrapbooking"), 1);
    assert.ok(filterTopics("midnight").some((t) => t.id === "midnightscrapbooking"));
  } finally {
    setPromotedTopicsCache([]);
  }
});

test("same emotion and Topic outranks emotion alone, which outranks Topic alone", () => {
  const both = emotionTopicScore(
    { emotion: "calm", topic: "nature" },
    { emotion: "calm", topic: "nature" },
  );
  const emotionOnly = emotionTopicScore(
    { emotion: "calm", topic: "nature" },
    { emotion: "calm", topic: "dinner" },
  );
  const topicOnly = emotionTopicScore(
    { emotion: "calm", topic: "nature" },
    { emotion: "anger", topic: "nature" },
  );
  const related = emotionTopicScore(
    { emotion: "joy", topic: "city" },
    { emotion: "hope", topic: "dinner" },
  );
  assert.equal(both, MATCH_WEIGHTS.emotion + MATCH_WEIGHTS.topic);
  assert.equal(emotionOnly, MATCH_WEIGHTS.emotion);
  assert.equal(topicOnly, MATCH_WEIGHTS.topic);
  assert.ok(both > emotionOnly && emotionOnly > topicOnly);
  assert.ok(related > 0 && related < emotionOnly);
});

test("reach picks the candidate strongest on emotion and Topic after the server score", () => {
  const candidates: Candidate[] = [
    {
      id: "a",
      score: 12,
      uri: "/api/photos/a/image",
      createdAt: "2026-11-01T00:00:00Z",
      theme: "dinner",
      emotion: "sad",
    },
    {
      id: "b",
      score: 11,
      uri: "/api/photos/b/image",
      createdAt: "2026-11-02T00:00:00Z",
      theme: "nature",
      emotion: "calm",
    },
    {
      id: "stock",
      score: 30,
      uri: "https://images.unsplash.com/photo-1",
      createdAt: null,
      theme: "nature",
      emotion: "calm",
    },
  ];
  const picked = selectReachTargets(candidates, {
    minScore: 4,
    limit: 1,
    alreadyOffered: [],
    emotion: "calm",
    topic: "nature",
  });
  assert.deepEqual(
    picked.map((c) => c.id),
    ["b"],
  );
  assert.ok(
    combinedMatchScore(11, { emotion: "calm", topic: "nature" }, { emotion: "calm", topic: "nature" }) >
      combinedMatchScore(12, { emotion: "calm", topic: "nature" }, { emotion: "sad", topic: "dinner" }),
  );
});
