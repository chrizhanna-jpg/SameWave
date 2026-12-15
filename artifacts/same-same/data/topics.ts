/**
 * Preset Topics for a Ripple — everyday life moments and occasions
 * (not abstract photo categories). Type-ahead uses labels, aliases,
 * and short descriptions. Ids reuse challenge/theme ids the server
 * already scores when a close match exists.
 *
 * Typing filters this list. "Something else" lets people leave a free-text
 * suggestion (`s:…`) that queues for review and never matches photos until
 * a maintenance role promotes it into the official list.
 *
 * Prefer broad everyday Topics so matching stays dense.
 *
 * Approved by Chris — edit this file only when intentionally changing the list.
 */

import { humanizePresetId } from "../core/presetLabel";
import { closestPresets } from "./typeahead";

/** Session cache of maintenance-promoted Topics (filled by topicSuggestions). */
let promotedExtras: Topic[] = [];

/** Server extras from GET /api/config/catalog — never replace built-ins. */
let serverExtras: Topic[] = [];

export function setPromotedTopicsCache(topics: readonly Topic[]): void {
  promotedExtras = [...topics];
}

export function peekPromotedTopics(): readonly Topic[] {
  return promotedExtras;
}

export function applyExtraTopics(list: readonly unknown[]): void {
  const builtin = new Set(TOPICS.map((t) => t.id));
  const next: Topic[] = [];
  const seen = new Set<string>();
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const id = typeof row.id === "string" ? row.id.trim().toLowerCase() : "";
    if (!/^[a-z][a-z0-9]{1,63}$/.test(id) || builtin.has(id) || seen.has(id)) continue;
    const label = typeof row.label === "string" ? row.label.trim() : "";
    if (!label) continue;
    const description =
      typeof row.description === "string" ? row.description.trim() : "";
    const aliases = Array.isArray(row.aliases)
      ? row.aliases
          .filter((a): a is string => typeof a === "string")
          .map((a) => a.trim())
          .filter(Boolean)
      : [];
    seen.add(id);
    next.push({ id, label, description, aliases });
  }
  serverExtras = next;
}

export function resetExtraTopicsForTests(): void {
  serverExtras = [];
}

export function peekServerExtraTopics(): readonly Topic[] {
  return serverExtras;
}

export interface Topic {
  id: string;
  label: string;
  /** One short line shown under the label in type-ahead. */
  description: string;
  /** Extra words that surface this Topic in the type-ahead. */
  aliases: readonly string[];
}

/** Last row in the Topic dropdown — expands in place to free-text. */
export const SOMETHING_ELSE_ID = "__something_else__";
export const SOMETHING_ELSE_LABEL = "Something else";

/** Free-text suggestion id prefix — never an official matching theme. */
export const TOPIC_SUGGESTION_PREFIX = "s:";

export function isTopicSuggestion(id: string | null | undefined): boolean {
  return Boolean(id && id.startsWith(TOPIC_SUGGESTION_PREFIX));
}

export function encodeTopicSuggestion(label: string): string {
  const cleaned = label.trim().replace(/\s+/g, " ").slice(0, 60);
  return `${TOPIC_SUGGESTION_PREFIX}${cleaned}`;
}

export function topicSuggestionLabel(id: string | null | undefined): string | null {
  if (!isTopicSuggestion(id)) return null;
  const label = id!.slice(TOPIC_SUGGESTION_PREFIX.length).trim();
  return label || null;
}

export function topicDisplayLabel(id: string | null | undefined): string | null {
  if (!id) return null;
  if (id === SOMETHING_ELSE_ID) return SOMETHING_ELSE_LABEL;
  const suggestion = topicSuggestionLabel(id);
  if (suggestion) return suggestion;
  return topicFor(id)?.label ?? humanizePresetId(id);
}

export const SUGGESTION_LIMIT = 6;

/**
 * Chris (29 Nov): first fourteen house / garden Daily prompts — also the
 * head of the in-app Topic browse list. Order is intentional; do not swap.
 */
export const HOUSE_GARDEN_TOPIC_IDS: readonly string[] = [
  "kitchenlight",
  "frontstep",
  "windowview",
  "houseplant",
  "gardenchair",
  "washingline",
  "doorway",
  "backyard",
  "morningmug",
  "bookshelf",
  "rainglass",
  "balconytable",
  "pethome",
  "eveninglamp",
] as const;

/**
 * Shown in the Topic picker before the person types — home & garden items
 * (and recent kitchen/home asks). Typing still searches the full TOPICS list.
 */
export const POPULAR_TOPICS: readonly string[] = [
  ...HOUSE_GARDEN_TOPIC_IDS,
  "lamp",
  "time",
  "drinks",
  "cocktails",
  "home",
  "garden",
  "plants",
  "furniture",
];

export const TOPICS: readonly Topic[] = [
  { id: "family", label: "Family", description: "People you share a home or blood with", aliases: ["mum", "mom", "dad", "parents", "kids", "child", "children", "relatives", "siblings", "cousin"] },
  { id: "friends", label: "Friends", description: "Mates, hangouts, the people you choose", aliases: ["friend", "mate", "mates", "buddy", "crew", "gang", "hangout", "hang out"] },
  { id: "date", label: "Date", description: "A romantic outing or evening together", aliases: ["dating", "partner", "boyfriend", "girlfriend", "romantic", "dinner date"] },
  { id: "baby", label: "Baby", description: "Tiny humans and new-parent life", aliases: ["infant", "newborn", "toddler", "buggy", "pram", "nursery"] },
  { id: "pets", label: "Pets", description: "The animals who live with you", aliases: ["pet", "animal", "hamster", "zoo"] },
  { id: "birds", label: "Birds", description: "Feathered visitors — garden, sky, or wild", aliases: ["bird", "robin", "sparrow", "garden bird", "backyard birds", "seagull", "owl", "nest", "pigeon", "crow", "duck", "blackbird"] },
  { id: "dogs", label: "Dogs", description: "Your dog or a canine moment", aliases: ["dog", "puppy", "pup", "puppies", "hound", "walkies", "dog walk", "canine", "terrier", "labrador"] },
  { id: "cats", label: "Cats", description: "Your cat or a feline moment", aliases: ["cat", "kitten", "kittens", "feline", "tabby", "kitty", "moggy"] },
  { id: "rabbits", label: "Rabbits", description: "Bunnies — pets, wild, or garden", aliases: ["rabbit", "bunny", "bunnies", "hare"] },
  { id: "fish", label: "Fish", description: "Fish tank, pond, or catch of the day", aliases: ["goldfish", "aquarium", "tropical fish", "koi", "angling", "fishing"] },
  { id: "horses", label: "Horses", description: "Horses, ponies, or riding", aliases: ["horse", "pony", "equine", "stable", "riding", "mare", "foal"] },
  { id: "breakfast", label: "Breakfast", description: "The first meal of the day", aliases: ["morning meal", "toast", "cereal", "eggs"] },
  { id: "brunch", label: "Brunch", description: "Late breakfast that stretches into lunch", aliases: ["late breakfast", "weekend brunch", "avocado"] },
  { id: "lunch", label: "Lunch", description: "The midday meal", aliases: ["midday", "sandwich", "salad", "soup", "noon meal"] },
  { id: "dinner", label: "Dinner", description: "The evening meal at the table", aliases: ["supper", "evening meal", "roast", "takeaway"] },
  { id: "picnic", label: "Picnic", description: "Eating outside on a blanket", aliases: ["outdoor lunch", "blanket meal", "park lunch", "hamper"] },
  { id: "coffee", label: "Coffee & tea", description: "What's in your cup right now", aliases: ["tea", "latte", "espresso", "cappuccino", "cuppa", "brew", "coffee"] },
  { id: "drinks", label: "Drinks", description: "Something to drink — soft, fizzy, or shared", aliases: ["drink", "beverage", "soft drink", "juice", "soda", "fizzy", "refreshment"] },
  { id: "cocktails", label: "Cocktails", description: "A mixed drink, bar night, or something shaken", aliases: ["cocktail", "mixed drink", "mocktail", "bar drink", "martini", "spritz", "negroni"] },
  { id: "cafe", label: "Café", description: "The place you go for a drink and a sit", aliases: ["coffee shop", "coffeehouse", "bakery sit-in", "tea room", "patisserie"] },
  { id: "cooking", label: "Cooking", description: "Making food with your own hands", aliases: ["bake", "baking", "kitchen", "recipe", "chopping", "stove", "oven", "meal prep"] },
  { id: "groceries", label: "Groceries", description: "What you bought or brought home", aliases: ["supermarket", "market shop", "food shop", "trolley"] },
  { id: "holiday", label: "Holiday", description: "Time away from the usual routine", aliases: ["vacation", "trip away", "getaway", "abroad", "resort", "break"] },
  { id: "roadtrip", label: "Road trip", description: "Miles of road and the view from the car", aliases: ["roadtrip", "drive", "highway", "car journey", "scenic drive"] },
  { id: "travel", label: "Travel", description: "Getting somewhere — bags, tickets, transit", aliases: ["airport", "flight", "passport", "suitcase", "journey", "station"] },
  { id: "camping", label: "Camping", description: "Sleeping outdoors under canvas", aliases: ["tent", "campsite", "glamping", "campfire", "sleep under stars"] },
  { id: "city", label: "City", description: "Streets, skyline, urban energy", aliases: ["urban", "downtown", "skyline", "street", "town centre"] },
  { id: "commute", label: "Commute", description: "How you get to work or school", aliases: ["bus", "train", "tube", "metro", "subway", "drive to work", "on the way"] },
  { id: "wheels", label: "On wheels", description: "Anything that rolls you along", aliases: ["car", "bike", "bicycle", "scooter", "motorbike", "driving", "cycling"] },
  { id: "work", label: "Work", description: "Your desk, your job, your day of work", aliases: ["office", "job", "desk", "meeting", "colleague", "workplace", "wfh"] },
  { id: "study", label: "Study", description: "Learning, homework, exams", aliases: ["school", "uni", "university", "college", "homework", "revision", "exam"] },
  { id: "shopping", label: "Shopping", description: "Browsing or buying on the high street", aliases: ["shop", "stores", "high street", "mall", "haul", "browsing"] },
  { id: "nightout", label: "Night out", description: "Out after dark with drinks or dancing", aliases: ["going out", "bar", "pub", "club", "drinks", "evening out"] },
  { id: "nature", label: "Nature", description: "Green, wild, or growing things", aliases: ["outdoors", "woods", "forest", "park", "wild"] },
  { id: "beach", label: "Beach", description: "Sand, shore, and salt air", aliases: ["seaside", "sand", "shore", "coast", "ocean", "sea swim"] },
  { id: "mountains", label: "Mountains", description: "Hills, peaks, and trails", aliases: ["hike", "hiking", "hill", "peak", "trail", "alpine", "summit"] },
  { id: "countryside", label: "Countryside", description: "Fields, lanes, and quiet villages", aliases: ["rural", "fields", "farm", "farm visit", "barn", "village", "country lane", "meadow"] },
  { id: "garden", label: "Garden", description: "Your outdoor patch, however small", aliases: ["yard", "backyard", "allotment", "patio", "balcony garden"] },
  { id: "plants", label: "Plants", description: "A plant you noticed up close", aliases: ["houseplant", "flower", "flowers", "pot plant", "greenery"] },
  { id: "water", label: "By the water", description: "Lake, river, canal, or harbour", aliases: ["lake", "river", "canal", "pond", "harbour", "dock", "ferry", "boat", "kayak", "sailing"] },
  { id: "sunset", label: "Sunset", description: "The sky as the day ends", aliases: ["dusk", "golden hour", "evening sky", "sundown"] },
  { id: "sunrise", label: "Sunrise", description: "First light and the morning sky", aliases: ["dawn sky", "first light", "morning sky"] },
  { id: "sky", label: "Sky", description: "Looking up — clouds, blue, horizon", aliases: ["clouds", "blue sky", "horizon", "looking up"] },
  {
    id: "moonstars",
    label: "Moon and stars",
    description: "The night sky: the moon, stars, a starry night",
    aliases: [
      "moon",
      "full moon",
      "crescent moon",
      "moonlight",
      "stars",
      "starry sky",
      "night sky",
      "stargazing",
      "constellation",
      "milky way",
      "shooting star",
      "astronomy",
    ],
  },
  { id: "rain", label: "Rain", description: "Wet weather and puddles", aliases: ["rainy", "umbrella", "drizzle", "wet day", "puddles"] },
  { id: "snow", label: "Snow", description: "White ground and cold air", aliases: ["snowy", "winter day", "frost", "snowfall"] },
  { id: "weather", label: "Weather", description: "Whatever the day is doing outside", aliases: ["storm", "wind", "fog", "mist", "sunny day", "cloudy"] },
  { id: "home", label: "Home", description: "Inside the place you live", aliases: ["house", "flat", "apartment", "living room", "sofa", "couch", "bedroom", "at home", "window", "looking out"] },
  { id: "morning", label: "Morning", description: "The start of your day", aliases: ["dawn", "early", "waking up", "start of day"] },
  { id: "night", label: "Night in", description: "Staying in after dark", aliases: ["evening in", "cosy night", "movie night", "sofa night"] },
  { id: "weekend", label: "Weekend", description: "Days off and slower time", aliases: ["saturday", "sunday", "days off", "lie-in", "free day"] },
  { id: "ritual", label: "Daily ritual", description: "The small thing you do every day", aliases: ["routine", "habit", "every day", "small ritual"] },
  { id: "chores", label: "Chores", description: "The jobs that keep life running", aliases: ["laundry", "dishes", "cleaning", "tidying", "housework"] },
  { id: "furniture", label: "Favourite chair", description: "The seat you always choose", aliases: ["sofa", "armchair", "seat", "desk chair"] },
  { id: "objects", label: "Something I love", description: "An object that means something", aliases: ["favourite thing", "keepsake", "gift", "shelf", "treasure"] },
  { id: "door", label: "Front door", description: "Where you come and go", aliases: ["entrance", "hallway", "keys", "coming home", "leaving home"] },
  { id: "smallthing", label: "A small good thing", description: "Tiny, easy to miss, made the day better", aliases: ["tiny joy", "little moment", "made my day", "small win"] },
  { id: "party", label: "Party", description: "A gathering with noise and people", aliases: ["house party", "gathering", "do"] },
  { id: "birthday", label: "Birthday", description: "Cake, candles, another year", aliases: ["bday", "cake", "candles", "birthday party"] },
  { id: "wedding", label: "Wedding", description: "Ceremony, vows, celebration", aliases: ["marriage", "bride", "groom", "ceremony", "reception", "hen do", "stag"] },
  { id: "celebration", label: "Celebration", description: "A toast, milestone, or festive moment", aliases: ["cheers", "toast", "anniversary", "milestone", "congrats", "festive", "fireworks", "sparklers"] },
  {
    id: "christmas_holidays",
    label: "Christmas & holidays",
    description: "Festive season and religious or cultural holidays",
    aliases: [
      "christmas",
      "xmas",
      "hanukkah",
      "diwali",
      "eid",
      "new year",
      "festive season",
      "santa",
      "christmas tree",
    ],
  },
  { id: "festival", label: "Festival", description: "Outdoor fest, music, carnival energy", aliases: ["fest", "outdoor festival", "music fest", "carnival"] },
  { id: "concert", label: "Concert", description: "Live music in a venue", aliases: ["gig", "live music", "show", "venue", "band night"] },
  { id: "walk", label: "Walk", description: "On foot with nowhere urgent", aliases: ["stroll", "amble", "evening walk", "footpath"] },
  { id: "run", label: "Run", description: "Jogging, parkrun, a proper run", aliases: ["jog", "jogging", "running", "parkrun", "sprint"] },
  { id: "gym", label: "Gym", description: "Weights, classes, getting stronger", aliases: ["workout", "weights", "fitness", "training", "exercise class"] },
  { id: "movement", label: "Sport", description: "A match, game, or active session", aliases: ["sports", "match", "game day", "football", "tennis", "yoga", "swim", "swimming"] },
  { id: "playing", label: "Play", description: "Playground, toys, unstructured fun", aliases: ["playground", "toys", "fun", "kids play", "park play"] },
  { id: "music", label: "Music", description: "What's playing — any way you hear it", aliases: ["headphones", "vinyl", "playlist", "singing", "song"] },
  { id: "listening", label: "Listening", description: "Podcast, audiobook, or the radio", aliases: ["podcast", "audiobook", "radio"] },
  { id: "reading", label: "Reading", description: "Words on a page or a screen", aliases: ["book", "novel", "magazine", "kindle", "page", "library"] },
  { id: "books", label: "Books", description: "What you're reading or the stack beside you", aliases: ["books", "novel", "reading a book", "paperback", "hardback", "spine", "chapter", "bookshop", "bookstore"] },
  { id: "art", label: "Art", description: "Making or looking at art", aliases: ["gallery", "museum", "drawing", "painting", "sketch", "exhibition"] },
  { id: "made", label: "Something I made", description: "Your hands made this", aliases: ["craft", "diy", "project", "handmade", "creative", "built"] },
  { id: "hobbies", label: "Hobby", description: "What you've been into lately", aliases: ["pastime", "into lately", "side project", "craft night"] },
  { id: "games", label: "Games", description: "Board, cards, console, or puzzle", aliases: ["board game", "video game", "cards", "console", "puzzle"] },
  { id: "wearing", label: "Outfit", description: "What you're wearing today", aliases: ["clothes", "fashion", "what I'm wearing", "shoes", "look of the day"] },
  { id: "selfie", label: "Selfie", description: "Today's you, however you feel", aliases: ["me today", "mirror selfie", "portrait of me"] },
  // Broad everyday additions (kept lean for denser matching — niche moments
  // fold into aliases on neighbouring Topics instead of new rows).
  { id: "bedtime", label: "Bedtime", description: "Settling down for the night", aliases: ["sleep", "bed", "pyjamas", "pajamas", "goodnight", "lights out"] },
  { id: "cinema", label: "Cinema", description: "At the pictures or a film night out", aliases: ["movie", "film", "movies", "theatre screening", "picturehouse"] },
  { id: "treat", label: "Treat", description: "Something sweet you chose for yourself", aliases: ["dessert", "ice cream", "cake slice", "pudding", "sweet", "gelato", "pastry", "croissant", "bakery"] },
  { id: "market", label: "Market", description: "Stalls, produce, market day", aliases: ["farmers market", "stalls", "outdoor market", "food market"] },
  { id: "waiting", label: "Waiting", description: "In a queue, on a platform, killing time", aliases: ["queue", "platform wait", "waiting room", "delayed"] },
  { id: "selfcare", label: "Self-care", description: "Bath, skincare, a moment for yourself", aliases: ["bath", "spa", "skincare", "massage", "pamper", "soak"] },
  { id: "phone", label: "On the phone", description: "A call with someone who matters", aliases: ["call", "facetime", "video call", "catching up by phone"] },
  // House / garden Daily leads (Chris 29 Nov) — also selectable as free Topics.
  { id: "kitchenlight", label: "Kitchen light", description: "Light on the counter, sink, or window in the kitchen", aliases: ["kitchen", "counter light", "kitchen window"] },
  { id: "frontstep", label: "Front step", description: "The step, porch, or threshold where you come and go", aliases: ["porch", "stoop", "doorstep", "front porch"] },
  { id: "windowview", label: "Window view", description: "Looking out from indoors", aliases: ["looking out", "through the window", "window light"] },
  { id: "houseplant", label: "Houseplant", description: "A plant living with you indoors", aliases: ["indoor plant", "pot plant", "leaf"] },
  { id: "gardenchair", label: "Garden chair", description: "The outdoor or balcony seat you rest in", aliases: ["patio chair", "deck chair", "outdoor seat"] },
  { id: "washingline", label: "Washing line", description: "Laundry in the air — pegs, sky, cloth", aliases: ["clothes line", "laundry line", "washing"] },
  { id: "doorway", label: "Doorway", description: "A frame you pass through at home", aliases: ["threshold", "hall door", "open door"] },
  { id: "backyard", label: "Backyard patch", description: "Your yard, courtyard, or little outdoor patch", aliases: ["back garden", "yard patch", "courtyard"] },
  { id: "morningmug", label: "Morning mug at home", description: "First cup of the day at home", aliases: ["morning coffee at home", "mug at home", "first cup"] },
  { id: "bookshelf", label: "Bookshelf corner", description: "Shelves, spines, a quiet corner of books", aliases: ["bookcase", "shelf corner", "reading corner"] },
  { id: "rainglass", label: "Rain on the glass", description: "Raindrops on a window or door pane", aliases: ["rainy window", "raindrops", "wet glass"] },
  { id: "balconytable", label: "Balcony/patio table", description: "The small outdoor table where life happens", aliases: ["patio table", "balcony table", "outdoor table"] },
  { id: "pethome", label: "Pet at home", description: "Your animal companion in the house", aliases: ["dog at home", "cat at home", "pet indoors"] },
  { id: "eveninglamp", label: "Evening lamp", description: "Warm indoor light after dark", aliases: ["lamp light", "cosy lamp", "night lamp"] },
  // Chris (29 Nov): Lamp as a free Topic (and Daily pool after the house/garden head).
  { id: "lamp", label: "Lamp", description: "A lamp at home — desk, table, bedside, or floor", aliases: ["lamps", "lampshade", "desk lamp", "table lamp", "bedside lamp", "floor lamp", "shade"] },
  // Chris (29 Nov): one Topic for time — clocks, watches, and similar.
  { id: "time", label: "Time", description: "Clocks, watches, and the time of day you noticed", aliases: ["clock", "clocks", "watch", "watches", "watchs", "wristwatch", "timepiece", "alarm clock", "wall clock", "pocket watch"] },
];

/** Hardcoded presets plus device-promoted and server catalog extras. */
export function allOfficialTopics(): readonly Topic[] {
  const promoted = peekPromotedTopics();
  if (promoted.length === 0 && serverExtras.length === 0) return TOPICS;
  const seen = new Set(TOPICS.map((t) => t.id));
  const extras: Topic[] = [];
  for (const t of [...promoted, ...serverExtras]) {
    if (seen.has(t.id)) continue;
    seen.add(t.id);
    extras.push(t);
  }
  return extras.length === 0 ? TOPICS : [...TOPICS, ...extras];
}

/** Alias used by daily topic pool / tests. */
export function allTopics(): readonly Topic[] {
  return allOfficialTopics();
}

export function topicFor(id: string | null | undefined): Topic | null {
  if (!id || isTopicSuggestion(id) || id === SOMETHING_ELSE_ID) return null;
  return allOfficialTopics().find((t) => t.id === id) ?? null;
}

/**
 * Type-ahead for Topics. Empty query → home & garden browse list.
 * Typing filters official Topics (including promoted). Never invents a
 * custom Topic id — use Something else for free text.
 */
export function filterTopics(query: string, limit = SUGGESTION_LIMIT): Topic[] {
  const q = query.trim().toLowerCase();
  const catalog = allOfficialTopics();
  // Empty query → home & garden browse list (not family/friends starters).
  if (!q) {
    const browse = POPULAR_TOPICS.map((id) => topicFor(id)).filter(
      (t): t is Topic => t != null,
    );
    return limit > 0 ? browse.slice(0, limit) : browse;
  }
  const scored = catalog.map((topic) => {
    const label = topic.label.toLowerCase();
    const id = topic.id.toLowerCase();
    const description = topic.description.toLowerCase();
    let score = 0;
    if (label === q || id === q) score = 100;
    else if (label.startsWith(q) || id.startsWith(q)) score = 80;
    else if (label.includes(q)) score = 50;
    else if (description.includes(q)) score = 35;
    for (const alias of topic.aliases) {
      const a = alias.toLowerCase().trim();
      if (!a) continue;
      if (a === q) { score = Math.max(score, 90); break; }
      if (a.startsWith(q)) score = Math.max(score, 70);
      else if (q.length >= 3 && a.includes(q)) score = Math.max(score, 40);
    }
    return { topic, score };
  }).filter((row) => row.score > 0);
  scored.sort((a, b) => b.score - a.score || a.topic.label.localeCompare(b.topic.label));
  if (scored.length > 0) return scored.slice(0, limit).map((row) => row.topic);
  return closestPresets(
    catalog,
    q,
    (topic) => [topic.label, topic.id, topic.description, ...topic.aliases],
    limit,
  );
}

/**
 * Neighbouring Topics for partial match scoring (pets ↔ species, birds ↔ nature).
 * Keep in sync with artifacts/api-server/src/lib/challengeTheme.ts THEME_ADJACENCY.
 */
export const TOPIC_ADJACENCY: Readonly<Record<string, readonly string[]>> = Object.freeze({
  pets: ["dogs", "cats", "rabbits", "fish", "horses", "birds"],
  dogs: ["pets", "cats", "rabbits", "horses"],
  cats: ["pets", "dogs", "rabbits", "fish"],
  rabbits: ["pets", "cats", "dogs"],
  fish: ["pets", "cats"],
  horses: ["pets", "dogs", "nature"],
  birds: ["nature", "pets", "plants"],
  nature: ["birds", "plants", "pets", "beach", "mountains"],
});

/** Default partial score when two Topics are adjacent (mirrors related emotions). */
export const DEFAULT_RELATED_TOPIC_FACTOR = 0.45;

/**
 * Exact official Topic → 1; adjacent Topics → partial; else 0.
 * Free-text suggestions never match (affinity 0) even if the wording matches.
 */
export function topicAffinity(
  a: string | null | undefined,
  b: string | null | undefined,
  relatedFactor: number = DEFAULT_RELATED_TOPIC_FACTOR,
): number {
  if (!a || !b) return 0;
  if (isTopicSuggestion(a) || isTopicSuggestion(b)) return 0;
  if (!topicFor(a) || !topicFor(b)) return 0;
  if (a === b) return 1;
  const adjacentA = TOPIC_ADJACENCY[a];
  const adjacentB = TOPIC_ADJACENCY[b];
  if (adjacentA?.includes(b) || adjacentB?.includes(a)) {
    const factor = Number.isFinite(relatedFactor) ? relatedFactor : DEFAULT_RELATED_TOPIC_FACTOR;
    return Math.min(1, Math.max(0, factor));
  }
  return 0;
}

