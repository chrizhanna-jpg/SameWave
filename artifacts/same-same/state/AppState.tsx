/**
 * The app's one store. It holds what the screens show (country, Ripples,
 * Waves), keeps the small things on the device, and does the quiet work in
 * the background: collecting Waves and inbox offers from the server.
 */
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { AppState as NativeAppState, Platform } from "react-native";

import {
  BUILD_95_CLERK_TOKEN_REFRESH_MARKER,
  clearGetJsonCache,
  createHttpBackend,
} from "@/backend/http";
import { errorKind, type Backend, type BackendErrorKind } from "@/backend/types";
import { apiOrigin } from "@/config/env";
import {
  PhotoGpsRequiredError,
  UPLOAD_LOCATION_NEEDED_MESSAGE,
  requireGpsCaptureCountry,
} from "@/core/captureCountry";
import { CAPTURE_FIX_TIMEOUT_MS } from "@/core/locationFix";
import {
  emptyReach,
  mergeRipples,
  newRipple,
  photoHistory,
  ripplesFromLegacyState,
  type HistoryPhoto,
} from "@/core/history";
import { travellingRipple, withReachPass } from "@/core/reach";
import {
  demoInboxBuildEnabled,
  demoInboxDefaultSeenWaveIds,
  demoWaveAfterAccept,
  isDemoOfferId,
  isDemoPhotoId,
  mergeDemoInboxWaves,
  removeDemoUpload,
  resolveDemoOffer,
} from "@/core/demoInbox";
import { shouldSuppressInboxOfferFromSync } from "@/core/inboxAcceptFlow";
import {
  isPreviewOfferId,
  previewWaveAfterAccept,
  resolvePreviewOffer,
  undoPreviewWave,
} from "@/core/sampleOffers";
import {
  stripPreviewOnlyIds,
  stripPreviewOnlyPairKeys,
  stripPreviewOnlyRememberedAt,
  stripPreviewOnlyWaves,
} from "@/core/stripSampleWaves";
import { testPhotosBuildEnabled } from "@/core/testPhotos";
import type { Offer, Ripple, SentRipple, Wave } from "@/core/types";
import {
  pinMineUriForRemember,
  resolveWaveMineDisplayUri,
  sanitizeMineUriOnMerge,
  uriBelongsToPhoto,
} from "@/core/waveMineUri";
import { traceWaveList, traceWavePhoto } from "@/core/waveLoopTrace";
import {
  appendWaveSeenTokens,
  dedupeWavesByPhotoPair,
  markUnopenedWavesSeen,
  mergeWaves,
  remapSeenWaveId,
  sortOffers,
  sortWaves,
  unseenWaves,
  unrevealedWaves,
  upsertWave,
  viewerOwnedPhotoIds,
  wavePhotoPairKey,
  withRevealedWaveId,
} from "@/core/waves";
import { createBootDiagnostics } from "@/core/bootDiagnostics";
import {
  applyPlanetWavesFetchFailure,
  applyPlanetWavesFetchSuccess,
  BUILD_93_PLANET_ALL_WAVES_MARKER,
  hydratePlanetWavesFromStorage,
  PLANET_WAVES_STORAGE_NAME,
} from "@/core/planetAllWavesCache";
import {
  clearPlanetWaveCatalog,
  replacePlanetWaveCatalog,
} from "@/core/planetWaveCatalog";
import { normalizeCountryCode } from "@/data/countries";
import { countryAt, countryHere } from "@/device/location";
import {
  cacheWavePhoto,
  encodeForUpload,
  keepRipplePhoto,
  readFileBase64,
  removeRipplePhoto,
  type ChosenPhoto,
} from "@/device/photos";
import {
  configureForegroundPushes,
  enablePushes,
  listenForPushes,
  pushPermission,
  type PushPermission,
  type PushTarget,
} from "@/device/push";
import {
  afterPushDeniedNotNow,
  afterPushDeniedNudgeShown,
  shouldOfferPushDeniedNudge,
} from "@/core/pushDeniedNudge";
import {
  readPushDeniedNudgeState,
  writePushDeniedNudgeState,
} from "@/device/pushDeniedNudgePrefs";
import {
  accountKey,
  LEGACY_KEYS,
  legacyDeviceId,
  readJson,
  readText,
  writeJson,
} from "@/device/storage";
import { emotionFor } from "@/data/emotions";
import {
  encodeTopicSuggestion,
  isTopicSuggestion,
  topicFor,
  topicSuggestionLabel,
} from "@/data/topics";
import { enqueueTopicSuggestion, loadPromotedTopics } from "@/core/topicSuggestions";
import { withTimeout } from "@/lib/timeout";
import { useSession } from "@/state/session";

export type SyncStatus = "idle" | "syncing" | "offline" | "failed";
export type CountryStatus = "checking" | "known" | "needed";
/** Post-sign-in gate while profile/country load from device + API. */
export type BootStatus = "idle" | "loading" | "slow" | "failed";

export interface RippleDraft {
  photo: ChosenPhoto;
  /** Emotion id from data/emotions.ts. */
  emotion: string | null;
  /** Topic id from data/topics.ts. */
  topic: string | null;
  /** Library mood id from data/vibes.ts (defaults from the emotion). */
  song: string | null;
  /** A short sound recorded for this Ripple (overrides library song when playing). */
  recording: { uri: string; mime: string } | null;
}

interface Profile {
  countryCode: string | null;
  /** False while the chosen country still has to reach the server. */
  countrySaved: boolean;
  /** When this version of the app was first opened for this account. */
  baselineAt: string;
  /** The notification prompt is shown once, after the first Ripple. */
  pushAsked: boolean;
  /** Photos from the previous app have been carried over. */
  migrated: boolean;
  /** One-time: existing caught Waves treated as opened when unopened tracking shipped. */
  caughtWavesOpenedMigrated?: boolean;
}

interface Hidden {
  photoIds: string[];
  waveIds: string[];
}

interface Data {
  accountId: string | null;
  ready: boolean;
  profile: Profile;
  country: CountryStatus;
  ripples: Ripple[];
  waves: Wave[];
  /** True once Waves have been read from the device or the server. */
  wavesKnown: boolean;
  /** Global Planet All Waves listing (cached + prefetched). */
  planetWaves: Wave[];
  /** True once All Waves have been read from the device or a successful fetch. */
  planetWavesKnown: boolean;
  /** Pending inbox offers waiting for the user's Wave-back / Dismiss. */
  offers: Offer[];
  offersKnown: boolean;
  /** Outgoing Ripples this user sent — waiting on the other person. */
  sentRipples: SentRipple[];
  sentRipplesKnown: boolean;
  /** Photo ids from GET /photos/mine — ownership source for inbox pair framing. */
  serverOwnedPhotoIds: string[];
  seenWaveIds: string[];
  /** Wave ids that already played the rings+swoosh reveal (persisted). */
  revealedWaveIds: string[];
  hidden: Hidden;
  sync: SyncStatus;
}

export interface AppStateValue {
  ready: boolean;
  country: CountryStatus;
  countryCode: string | null;
  /** Post-sign-in load: slow/failed replace the bare infinite ring. */
  boot: BootStatus;
  /** Human detail when boot is slow or failed. */
  bootDetail: string | null;
  /** Re-run device + profile load after a boot failure. */
  retryBoot(): void;
  /** Waves on the map, newest first. */
  waves: Wave[];
  wavesKnown: boolean;
  /** Planet All Waves listing, hydrated from cache and refreshed in the background. */
  planetWaves: Wave[];
  planetWavesKnown: boolean;
  /** Refresh Planet All Waves without wiping a cached listing on error. */
  refreshPlanetWaves(options?: { force?: boolean }): Promise<void>;
  /**
   * Pending inbox offers (other people's Ripples aimed at my photos).
   * Not auto-accepted — the Wave tab lets the user Wave back or Dismiss.
   */
  offers: Offer[];
  offersKnown: boolean;
  /** Same-votes the user sent that are still waiting on a response. */
  sentRipples: SentRipple[];
  sentRipplesKnown: boolean;
  /** Viewer-owned photo ids (ripples ∪ GET /photos/mine) for inbox/Match framing. */
  ownedPhotoIds: ReadonlySet<string>;
  /** Wave tab: accept (verdict same) or dismiss (verdict different). */
  respondToOffer(offerId: string, verdict: "same" | "different"): Promise<void>;
  /**
   * Undo Wave, keep Ripple: drop from Waves caught; pending echo returns to
   * Ripples received / Make a wave when the other side still has a standing offer.
   */
  undoWave(waveId: string): Promise<void>;
  /**
   * Keep a just-formed Wave in Waves caught / map immediately. Survives a
   * briefly stale `listWaves()` via mergeWaves grace — does not replace the list.
   */
  rememberWave(wave: Wave): void;
  /** Waves that have arrived and not been opened, oldest first. */
  newWaves: Wave[];
  /** Persisted opened Wave ids (live + demo client fixtures). */
  seenWaveIds: string[];
  /**
   * Mutual Waves that still need the full-screen reveal (rings + swoosh),
   * oldest first. Used when opening a Wave with reveal=1 (e.g. from Waves list).
   * Launch/resume no longer auto-opens these — the Waves tab dot is the cue.
   */
  unrevealedWaves: Wave[];
  /** Persist that the reveal ceremony has run (or been skipped) for this Wave. */
  markWaveRevealed(waveId: string): void;
  /** True when this Wave should still play the reveal ceremony. */
  shouldRevealWave(waveId: string): boolean;
  /** The latest Ripple, while it is still waiting for a Wave. */
  travelling: Ripple | null;
  history: HistoryPhoto[];
  sync: SyncStatus;
  backend: Backend;
  /** A tapped notification asked for this Wave. Cleared once handled. */
  pushTarget: PushTarget | null;
  clearPushTarget(): void;
  setCountry(countryCode: string): Promise<void>;
  /** Uploads the photo. Throws a BackendError when it does not reach the server. */
  sendRipple(draft: RippleDraft): Promise<Ripple>;
  /**
   * True until Ripple dismisses the post-send waiting UI after a Match offer.
   * Independent of `travelling` so re-entering Home shows buttons.
   * Armed on Match offer — not on photo upload (upload opens Match first).
   */
  postSendWaiting: boolean;
  /**
   * True once the user has offered a Ripple on Match. Gates "Your Ripple is out
   * there" with `postSendWaiting`.
   */
  postSendRippleOffered: boolean;
  /**
   * True after any successful upload this JS session. Match close/empty uses
   * this so we return to Ripple (not Home) even before a Ripple was offered.
   */
  sentThisSession: boolean;
  /** Match: user offered a Ripple — arm splash flags. */
  markPostSendRippleOffered(): void;
  /** Leave Home waiting / tap Send another — clear until the next send. */
  dismissPostSendWaiting(): void;
  /** Home blur: clear photo-only wait; keep Ripple-sent rings confirmation. */
  dismissHomePhotoWaiting(): void;
  /** Clears waiting only if a Ripple was offered (Ripple-tab confirmation). */
  dismissRippleSentWaiting(): void;
  syncNow(options?: { force?: boolean }): Promise<void>;
  /**
   * Drop sticky preview-only sample Waves from memory + storage when
   * TEST_PHOTOS is off. Safe to call on Waves tab open so the count/carousel
   * clear before /echoes/mine returns (no manual AsyncStorage wipe).
   */
  purgePreviewOnlyWaves(): void;
  /** Match screen: remember candidates already shown without counting a background look. */
  recordMatchSeen(myPhotoId: string, theirIds: readonly string[]): void;
  /** Match screen closed / mutual Wave: count one look and remember seen photos. */
  finishMatchLook(myPhotoId: string, theirIds: readonly string[]): void;
  markWaveSeen(waveId: string): void;
  /** Waves tab: dismiss every unopened caught Wave badge (persisted by photo pair). */
  markAllUnopenedWavesSeen(): void;
  deletePhoto(photoId: string): Promise<void>;
  /** Soft-remove an upload (Past moments). Waves already caught are kept. */
  removeUpload(photoId: string): Promise<void>;
  /** Full account wipe on the server, then local clear. Caller signs out after. */
  deleteAccount(): Promise<void>;
  reportWave(wave: Wave, reason: string): Promise<void>;
  /** True once the first Ripple has gone and the notification prompt has not been shown. */
  shouldAskForPushes: boolean;
  askForPushes(): Promise<PushPermission>;
  /**
   * After a Ripple or on Waves with pending/new Wave: system prompt when
   * undetermined; settings nudge when denied (rate-limited). Never on first launch.
   */
  considerPushPrompt(trigger: "post-ripple" | "waves"): Promise<void>;
  pushDeniedNudgeVisible: boolean;
  dismissPushDeniedNudge(action: "open-settings" | "not-now"): Promise<void>;
  /** Sent Ripples on this device (newest first) — Match screen needs the active one. */
  ripples: Ripple[];
  /**
   * Ensure a local Ripple stub exists so Match can load a deck for photoId
   * (Past moments → Match again). Does not re-upload.
   */
  ensureRippleForMatch(input: {
    photoId: string;
    sentAt?: string | null;
    theme?: string | null;
    tags?: readonly string[];
    subjects?: readonly string[];
    emotion?: string | null;
    musicGenre?: string | null;
  }): void;
}

const AppStateContext = createContext<AppStateValue | null>(null);

export function useAppState(): AppStateValue {
  const value = useContext(AppStateContext);
  if (!value) throw new Error("useAppState must be used inside AppStateProvider");
  return value;
}

const SYNC_MIN_GAP_MS = 60_000;
/**
 * Show “still waking…” only after a real stall. Render free-plan cold starts
 * can take tens of seconds, but a warm API often finishes getToken + profile
 * in well under this — keep the calm “Getting your account ready…” card first.
 */
const BOOT_SLOW_MS = 20_000;
/**
 * Hard stop for the starting gate. Covers token + /users/me (25s) with a little
 * spare; never leave RippleRings spinning with no way out.
 */
const BOOT_FAIL_MS = 35_000;
const BOOT_COUNTRY_TIMEOUT_MS = 28_000;
/** Clerk can report signedIn before getToken() returns a bearer token after OAuth. */
const BOOT_TOKEN_POLL_MS = 300;
const BOOT_TOKEN_WAIT_MS = 10_000;

async function waitForBootToken(
  getToken: (options?: { fresh?: boolean }) => Promise<string | null>,
): Promise<boolean> {
  const deadline = Date.now() + BOOT_TOKEN_WAIT_MS;
  // Always skip the Clerk cache on boot so a post-update stale JWT cannot
  // make the first /users/me or Planet prefetch look signed-out.
  while (Date.now() < deadline) {
    const token = await getToken({ fresh: true }).catch(() => null);
    if (token) return true;
    await new Promise((resolve) => setTimeout(resolve, BOOT_TOKEN_POLL_MS));
  }
  return false;
}

function freshProfile(): Profile {
  return {
    countryCode: null,
    countrySaved: false,
    baselineAt: new Date().toISOString(),
    pushAsked: false,
    migrated: false,
  };
}

function emptyData(): Data {
  return {
    accountId: null,
    ready: false,
    profile: freshProfile(),
    country: "checking",
    ripples: [],
    waves: [],
    wavesKnown: false,
    planetWaves: [],
    planetWavesKnown: false,
    offers: [],
    offersKnown: false,
    sentRipples: [],
    sentRipplesKnown: false,
    serverOwnedPhotoIds: [],
    seenWaveIds: [],
    revealedWaveIds: [],
    hidden: { photoIds: [], waveIds: [] },
    sync: "idle",
  };
}

/**
 * Wave photos that are still text are too large to store; they come back on
 * the next sync. Preview-only sample Waves are omitted when TEST_PHOTOS is off
 * so they cannot resurrect on the keepsake map after a real sync.
 */
function wavesForStorage(waves: Wave[]): Wave[] {
  const light = (uri: string | null) => (uri && uri.startsWith("data:") ? null : uri);
  return stripPreviewOnlyWaves(waves, testPhotosBuildEnabled()).map((wave) => ({
    ...wave,
    mine: { ...wave.mine, uri: light(wave.mine.uri) },
    theirs: { ...wave.theirs, uri: light(wave.theirs.uri) },
  }));
}

/** Drop sticky sample/preview Wave protect stamps when samples are off. */
function prunePreviewOnlyWaveProtect(
  waves: readonly Wave[],
  rememberedAt: Map<string, number>,
  pairKeys: Set<string>,
): { waves: Wave[]; rememberedAt: Map<string, number>; pairKeys: Set<string> } {
  const samplesOn = testPhotosBuildEnabled();
  const nextAt = stripPreviewOnlyRememberedAt(rememberedAt, samplesOn);
  const nextWaves = stripPreviewOnlyWaves(waves, samplesOn);
  const nextPairs = stripPreviewOnlyPairKeys(pairKeys, waves, samplesOn);
  for (const wave of nextWaves) {
    if (nextAt.has(wave.id)) nextPairs.add(wavePhotoPairKey(wave));
  }
  return { waves: nextWaves, rememberedAt: nextAt, pairKeys: nextPairs };
}

async function withCachedPhotos(waves: Wave[]): Promise<Wave[]> {
  const out: Wave[] = [];
  // One at a time: each photo is a large string and phones have little spare memory.
  for (const wave of waves) {
    out.push({
      ...wave,
      mine: { ...wave.mine, uri: await cacheWavePhoto(wave.mine.photoId, wave.mine.uri) },
      theirs: { ...wave.theirs, uri: await cacheWavePhoto(wave.theirs.photoId, wave.theirs.uri) },
    });
  }
  return out;
}

function legacyCountry(raw: string | null): string | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as { myCountryCode?: unknown };
    return typeof parsed.myCountryCode === "string"
      ? normalizeCountryCode(parsed.myCountryCode)
      : null;
  } catch {
    return null;
  }
}

export function AppStateProvider({ children }: { children: React.ReactNode }) {
  const session = useSession();
  const accountId = session.status === "signedIn" ? session.accountId : null;
  const getToken = session.getToken;
  const accountIdRef = useRef(accountId);
  accountIdRef.current = accountId;

  const backend = useMemo<Backend>(
    () =>
      createHttpBackend({
        origin: apiOrigin(),
        getToken,
        getDeviceId: legacyDeviceId,
        getAccountId: () => accountIdRef.current,
      }),
    [getToken],
  );

  const [data, setData] = useState<Data>(emptyData);
  const dataRef = useRef(data);
  const [now, setNow] = useState(() => Date.now());
  const [pushTarget, setPushTarget] = useState<PushTarget | null>(null);
  const [sentThisSession, setSentThisSession] = useState(false);
  const [pushDeniedNudgeVisible, setPushDeniedNudgeVisible] = useState(false);
  const pushPromptBusyRef = useRef(false);
  const [postSendWaiting, setPostSendWaiting] = useState(false);
  const [postSendRippleOffered, setPostSendRippleOffered] = useState(false);
  const [boot, setBoot] = useState<BootStatus>("idle");
  const [bootDetail, setBootDetail] = useState<string | null>(null);
  const [bootAttempt, setBootAttempt] = useState(0);

  /** Updates what the screens see and what background work reads, together. */
  const commit = useCallback((change: (current: Data) => Data) => {
    const next = change(dataRef.current);
    dataRef.current = next;
    setData(next);
    return next;
  }, []);

  const save = useCallback(
    (
      name:
        | "profile"
        | "ripples"
        | "seen"
        | "revealed"
        | "hidden"
        | "waves"
        | "planetWaves",
    ) => {
      const current = dataRef.current;
      if (!current.accountId) return;
      const key = accountKey(current.accountId, name);
      if (name === "profile") void writeJson(key, current.profile);
      else if (name === "ripples") void writeJson(key, current.ripples);
      else if (name === "seen") void writeJson(key, current.seenWaveIds);
      else if (name === "revealed") void writeJson(key, current.revealedWaveIds);
      else if (name === "hidden") void writeJson(key, current.hidden);
      else if (name === "planetWaves") {
        void writeJson(key, wavesForStorage(current.planetWaves));
      } else void writeJson(key, wavesForStorage(current.waves));
    },
    [],
  );

  const syncing = useRef<Promise<void> | null>(null);
  const lastSyncAt = useRef(0);
  const planetWavesInFlight = useRef<Promise<void> | null>(null);
  void BUILD_93_PLANET_ALL_WAVES_MARKER;
  void BUILD_95_CLERK_TOKEN_REFRESH_MARKER;
  /** rememberWave / view timestamps — mergeWaves keeps these through stale listWaves. */
  const rememberedWaveAtRef = useRef<Map<string, number>>(new Map());
  /** Photo-pair keys of just-made Waves — survive server id remaps. */
  const rememberedPairKeysRef = useRef<Set<string>>(new Set());

  const persistRememberedWaves = useCallback(() => {
    const accountId = dataRef.current.accountId;
    if (!accountId) return;
    const rememberedAt = Object.fromEntries(rememberedWaveAtRef.current);
    const pairKeys = [...rememberedPairKeysRef.current];
    void writeJson(accountKey(accountId, "rememberedWaves"), {
      rememberedAt,
      pairKeys,
    });
  }, []);

  const stampRememberedWave = useCallback(
    (wave: Pick<Wave, "id" | "mine" | "theirs">, atMs: number = Date.now()) => {
      if (!wave?.id) return;
      rememberedWaveAtRef.current.set(wave.id, atMs);
      rememberedPairKeysRef.current.add(wavePhotoPairKey(wave));
      persistRememberedWaves();
    },
    [persistRememberedWaves],
  );

  /** Immediate local purge — Waves tab open must not wait on sync. */
  const purgePreviewOnlyWaves = useCallback(() => {
    if (testPhotosBuildEnabled()) return;
    const before = dataRef.current.waves;
    const beforeProtect = rememberedWaveAtRef.current.size;
    const pruned = prunePreviewOnlyWaveProtect(
      before,
      rememberedWaveAtRef.current,
      rememberedPairKeysRef.current,
    );
    rememberedWaveAtRef.current = pruned.rememberedAt;
    rememberedPairKeysRef.current = pruned.pairKeys;
    const wavesChanged = pruned.waves.length !== before.length;
    const protectChanged = pruned.rememberedAt.size !== beforeProtect;
    if (!wavesChanged && !protectChanged) return;
    if (wavesChanged) {
      commit((current) => ({
        ...current,
        waves: pruned.waves,
        seenWaveIds: stripPreviewOnlyIds(current.seenWaveIds, false),
        revealedWaveIds: stripPreviewOnlyIds(current.revealedWaveIds, false),
        hidden: {
          ...current.hidden,
          waveIds: stripPreviewOnlyIds(current.hidden.waveIds, false),
        },
      }));
      save("waves");
      save("revealed");
    }
    if (protectChanged) persistRememberedWaves();
  }, [commit, persistRememberedWaves, save]);

  const mergeIncomingWaves = useCallback((local: Wave[], remote: Wave[]) => {
    const samplesOn = testPhotosBuildEnabled();
    // Never let preview-only Waves outrank /api/echoes/mine when samples are off.
    const beforeProtect = rememberedWaveAtRef.current.size;
    const pruned = prunePreviewOnlyWaveProtect(
      local,
      rememberedWaveAtRef.current,
      rememberedPairKeysRef.current,
    );
    rememberedWaveAtRef.current = pruned.rememberedAt;
    rememberedPairKeysRef.current = pruned.pairKeys;
    if (pruned.rememberedAt.size !== beforeProtect) {
      persistRememberedWaves();
    }
    const localClean = pruned.waves;
    const protectIds = new Set<string>([
      ...stripPreviewOnlyIds(dataRef.current.seenWaveIds, samplesOn),
      ...stripPreviewOnlyIds(dataRef.current.revealedWaveIds, samplesOn),
      ...rememberedWaveAtRef.current.keys(),
    ]);
    const protectPairKeys = new Set<string>(rememberedPairKeysRef.current);
    const ripples = dataRef.current.ripples;
    const beforeIds = localClean.map((w) => w.id);
    const remoteIds = remote.map((w) => w.id);
    const merged = mergeWaves(localClean, remote, Date.now(), {
      protectIds,
      protectPairKeys,
      rememberedAtById: rememberedWaveAtRef.current,
      onIdRemap: (fromId, toId) => {
        const prior = rememberedWaveAtRef.current.get(fromId);
        if (prior != null) {
          rememberedWaveAtRef.current.set(toId, prior);
          rememberedWaveAtRef.current.delete(fromId);
        }
        const priorSeen = dataRef.current.seenWaveIds;
        const nextSeen = remapSeenWaveId(priorSeen, fromId, toId);
        if (
          nextSeen.length !== priorSeen.length ||
          nextSeen.some((id, i) => id !== priorSeen[i])
        ) {
          dataRef.current = { ...dataRef.current, seenWaveIds: nextSeen };
          save("seen");
        }
        // Pair key stays; stamp already covers the pair.
        persistRememberedWaves();
        traceWaveList("idRemap", {
          waveId: toId,
          detail: `${fromId} → ${toId}`,
        });
      },
    });
    const mergedIds = merged.map((w) => w.id);
    const dropped = beforeIds.filter((id) => !mergedIds.includes(id) && !remoteIds.includes(id));
    traceWaveList("mergeIncomingWaves", {
      localIds: beforeIds,
      remoteIds,
      mergedIds,
      protectIds: [...protectIds],
      rememberedAt: Object.fromEntries(rememberedWaveAtRef.current),
      detail:
        remote.length < local.length
          ? `shorter remote (${remote.length}<${local.length}); droppedLocal=${dropped.join(",") || "none"}`
          : `droppedLocal=${dropped.join(",") || "none"}`,
      rejected: dropped.length > 0,
    });
    // Strip sticky file:// URIs that belong to a different Ripple (photo bleed).
    return merged.map((wave) => {
      const uri = sanitizeMineUriOnMerge(wave.mine.photoId, wave.mine.uri, ripples);
      if (uri === wave.mine.uri) return wave;
      traceWavePhoto("mergeIncomingWaves.sanitize", {
        waveId: wave.id,
        minePhotoId: wave.mine.photoId,
        uri: wave.mine.uri,
        detail: `cleared foreign file → ${uri ?? "null"}`,
        rejected: true,
      });
      return { ...wave, mine: { ...wave.mine, uri } };
    });
  }, [persistRememberedWaves, save]);

  const refreshPlanetWaves = useCallback(async (options?: { force?: boolean }) => {
    const forAccount = dataRef.current.accountId;
    if (!forAccount || !dataRef.current.ready) return;
    if (planetWavesInFlight.current) {
      await planetWavesInFlight.current;
      if (!options?.force) return;
      if (dataRef.current.accountId !== forAccount || !dataRef.current.ready) return;
    }
    const stillCurrent = () => dataRef.current.accountId === forAccount;
    const run = (async () => {
      try {
        const remote = await backend.listPlanetWaves();
        if (!stillCurrent()) return;
        const next = applyPlanetWavesFetchSuccess(
          stripPreviewOnlyWaves(remote, testPhotosBuildEnabled()),
        );
        commit((current) => ({
          ...current,
          planetWaves: next.planetWaves,
          planetWavesKnown: next.planetWavesKnown,
        }));
        save("planetWaves");
        replacePlanetWaveCatalog(next.planetWaves);
      } catch {
        if (!stillCurrent()) return;
        const kept = applyPlanetWavesFetchFailure({
          planetWaves: dataRef.current.planetWaves,
          planetWavesKnown: dataRef.current.planetWavesKnown,
        });
        commit((current) => ({
          ...current,
          planetWaves: kept.planetWaves,
          planetWavesKnown: kept.planetWavesKnown,
        }));
      }
    })().finally(() => {
      if (planetWavesInFlight.current === run) planetWavesInFlight.current = null;
    });
    planetWavesInFlight.current = run;
    await run;
  }, [backend, commit, save]);
  const refreshPlanetWavesRef = useRef(refreshPlanetWaves);
  refreshPlanetWavesRef.current = refreshPlanetWaves;

  const runSync = useCallback(async () => {
    const forAccount = dataRef.current.accountId;
    if (!forAccount || !dataRef.current.ready) return;
    const stillCurrent = () => dataRef.current.accountId === forAccount;
    commit((current) => ({ ...current, sync: "syncing" }));
    // Wake Render and fill All Waves without blocking inbox / My Waves.
    void refreshPlanetWaves();
    try {
      const profile = dataRef.current.profile;
      if (profile.countryCode && !profile.countrySaved) {
        await backend.setCountry(profile.countryCode);
        if (!stillCurrent()) return;
        commit((current) => ({ ...current, profile: { ...current.profile, countrySaved: true } }));
        save("profile");
      }

      // Inbox stays pending until the user Waves back or Dismisses on the Wave tab.
      // Do not auto-accept here (offersToAccept / acceptOffer loop removed).
      const [offers, waves, sentRipples, pastMoments] = await Promise.all([
        backend.listOffers(),
        backend.listWaves(),
        backend.listSentRipples(),
        backend.listPastMoments().catch(() => []),
      ]);
      if (!stillCurrent()) return;
      const inboxSynced = offers.filter(
        (offer) => !shouldSuppressInboxOfferFromSync(offer.id),
      );
      commit((current) => ({
        ...current,
        // Newest received Ripple first — same helper as Waves tab strips.
        offers: sortOffers(inboxSynced),
        offersKnown: true,
        sentRipples,
        sentRipplesKnown: true,
        serverOwnedPhotoIds: pastMoments.map((p) => p.id),
      }));

      const store = async (list: Wave[]) => {
        // Cache remote bytes first, then merge into whatever the UI already
        // shows — never replace the whole list with a lagging server snapshot.
        const cached = await withCachedPhotos(list);
        if (!stillCurrent()) return;
        commit((current) => ({
          ...current,
          waves: mergeIncomingWaves(current.waves, cached),
          wavesKnown: true,
        }));
        save("waves");
      };
      await store(waves);

      if (!stillCurrent()) return;
      lastSyncAt.current = Date.now();
      commit((current) => ({ ...current, sync: "idle" }));
    } catch (error) {
      if (!stillCurrent()) return;
      commit((current) => ({
        ...current,
        sync: errorKind(error) === "unreachable" ? "offline" : "failed",
      }));
    } finally {
      setNow(Date.now());
    }
  }, [backend, commit, mergeIncomingWaves, refreshPlanetWaves, save]);

  const syncNow = useCallback(
    async (options?: { force?: boolean }) => {
      if (syncing.current) {
        await syncing.current;
        if (!options?.force) return;
      }
      if (!options?.force && Date.now() - lastSyncAt.current < SYNC_MIN_GAP_MS) return;
      const run = runSync().finally(() => {
        if (syncing.current === run) syncing.current = null;
      });
      syncing.current = run;
      await run;
    },
    [runSync],
  );
  const syncNowRef = useRef(syncNow);
  syncNowRef.current = syncNow;

  const retryBoot = useCallback(() => {
    setBoot("loading");
    setBootDetail(null);
    setBootAttempt((n) => n + 1);
  }, []);

  // Load what the device remembers for this account, then catch up with the server.
  useEffect(() => {
    lastSyncAt.current = 0;
    if (!accountId) {
      clearGetJsonCache();
      clearPlanetWaveCatalog();
      planetWavesInFlight.current = null;
      commit(() => emptyData());
      setBoot("idle");
      setBootDetail(null);
      return;
    }
    let cancelled = false;
    let deferCountryNeeded = false;
    setBoot("loading");
    setBootDetail(null);
    commit(() => ({ ...emptyData(), accountId }));

    const diagnostics = createBootDiagnostics({
      accountId,
      getToken,
      bootAttempt,
    });
    diagnostics.mark("boot_start");

    const slowTimer = setTimeout(() => {
      if (cancelled) return;
      setBoot((current) => (current === "loading" ? "slow" : current));
      setBootDetail(
        "SameWave's server can take a minute to wake. Hang on, or try again if this stalls.",
      );
    }, BOOT_SLOW_MS);

    const failTimer = setTimeout(() => {
      if (cancelled) return;
      console.warn("[boot] timed out still checking country / ready");
      const stallMessage =
        "Couldn't finish signing you in. Check your connection, wait for the server to wake, then try again.";
      diagnostics.reportStall(stallMessage);
      setBoot("failed");
      setBootDetail(stallMessage);
      // Unblock the layout: country picker beats an infinite "checking" spinner.
      commit((current) =>
        current.ready
          ? current.country === "checking"
            ? { ...current, country: "known" }
            : current
          : {
              ...current,
              ready: true,
              country: "known",
            },
      );
    }, BOOT_FAIL_MS);

    const stillCurrent = () => !cancelled && dataRef.current.accountId === accountId;

    void (async () => {
      try {
        const [savedProfile, savedRipples, seenWaveIds, revealedWaveIds, hidden, savedWaves, savedRemembered, savedPlanetWaves] =
          await Promise.all([
            readJson<Profile | null>(accountKey(accountId, "profile"), null),
            readJson<Ripple[]>(accountKey(accountId, "ripples"), []),
            readJson<string[]>(accountKey(accountId, "seen"), []),
            readJson<string[]>(accountKey(accountId, "revealed"), []),
            readJson<Hidden>(accountKey(accountId, "hidden"), { photoIds: [], waveIds: [] }),
            readJson<Wave[] | null>(accountKey(accountId, "waves"), null),
            readJson<{
              rememberedAt?: Record<string, number>;
              pairKeys?: string[];
            } | null>(accountKey(accountId, "rememberedWaves"), null),
            readJson<Wave[] | null>(accountKey(accountId, PLANET_WAVES_STORAGE_NAME), null),
            // Warm promoted Topics into the picker before compose mounts.
            loadPromotedTopics().catch(() => []),
          ]);
        diagnostics.mark("local_hydrate_done");
        let profile: Profile = { ...freshProfile(), ...(savedProfile ?? {}) };
        let ripples = Array.isArray(savedRipples) ? savedRipples : [];
        if (!profile.migrated) {
          const legacy = await readText(LEGACY_KEYS.state);
          ripples = mergeRipples(ripples, ripplesFromLegacyState(legacy));
          profile = {
            ...profile,
            migrated: true,
            countryCode: profile.countryCode ?? legacyCountry(legacy),
          };
        }
        if (!stillCurrent()) return;
        // Restore protect stamps across Fast Refresh / process death so a
        // stale shorter listWaves cannot wipe Waves caught after make.
        // When TEST_PHOTOS is off, drop preview-only sample Wave ids so they
        // cannot stick on Planet / Waves after a real /echoes/mine sync.
        const samplesOn = testPhotosBuildEnabled();
        const rawSavedWaves = Array.isArray(savedWaves) ? savedWaves : [];
        const rawRemembered = new Map(
          Object.entries(savedRemembered?.rememberedAt ?? {}).filter(
            (entry): entry is [string, number] =>
              typeof entry[0] === "string" && typeof entry[1] === "number",
          ),
        );
        const rawPairKeys = new Set(
          Array.isArray(savedRemembered?.pairKeys) ? savedRemembered.pairKeys : [],
        );
        const pruned = prunePreviewOnlyWaveProtect(
          rawSavedWaves,
          rawRemembered,
          rawPairKeys,
        );
        rememberedWaveAtRef.current = pruned.rememberedAt;
        rememberedPairKeysRef.current = pruned.pairKeys;
        const bootWaves = pruned.waves;
        const bootPlanet = hydratePlanetWavesFromStorage(
          Array.isArray(savedPlanetWaves)
            ? stripPreviewOnlyWaves(savedPlanetWaves, samplesOn)
            : savedPlanetWaves,
        );
        let bootSeen = stripPreviewOnlyIds(
          Array.isArray(seenWaveIds) ? seenWaveIds : [],
          samplesOn,
        );
        let seedExistingWavesAsOpened = false;
        if (!profile.caughtWavesOpenedMigrated) {
          for (const wave of bootWaves) {
            if (wave.id) bootSeen = appendWaveSeenTokens(bootSeen, wave);
          }
          profile = { ...profile, caughtWavesOpenedMigrated: true };
          seedExistingWavesAsOpened = true;
        }
        if (demoInboxBuildEnabled()) {
          for (const id of demoInboxDefaultSeenWaveIds()) {
            const wave = mergeDemoInboxWaves(bootWaves).find((w) => w.id === id);
            bootSeen = wave ? appendWaveSeenTokens(bootSeen, wave) : [...bootSeen, id];
          }
        }
        const bootMergedForSeen = dedupeWavesByPhotoPair(
          demoInboxBuildEnabled() ? mergeDemoInboxWaves(bootWaves) : bootWaves,
        );
        for (const wave of bootMergedForSeen) {
          if (bootSeen.includes(wave.id)) {
            bootSeen = appendWaveSeenTokens(bootSeen, wave);
          }
        }
        const bootRevealed = stripPreviewOnlyIds(
          [
            ...new Set([
              ...(Array.isArray(revealedWaveIds) ? revealedWaveIds : []),
              ...(Array.isArray(seenWaveIds) ? seenWaveIds : []),
            ]),
          ],
          samplesOn,
        );
        const bootHiddenWaveIds = stripPreviewOnlyIds(
          Array.isArray(hidden?.waveIds) ? hidden.waveIds : [],
          samplesOn,
        );
        if (!samplesOn && rawSavedWaves.length !== bootWaves.length) {
          // Rewrite storage without sample Waves so they cannot come back.
          void writeJson(accountKey(accountId, "waves"), wavesForStorage(bootWaves));
          void writeJson(accountKey(accountId, "rememberedWaves"), {
            rememberedAt: Object.fromEntries(rememberedWaveAtRef.current),
            pairKeys: [...rememberedPairKeysRef.current],
          });
        }
        // Stay on `checking` until /users/me returns when local storage has no country.
        const bootCountry: CountryStatus = profile.countryCode ? "known" : "checking";
        commit((current) => ({
          ...current,
          ready: true,
          profile,
          country: bootCountry,
          ripples,
          seenWaveIds: bootSeen,
          // Seed from seen so Waves opened before this field existed skip auto-reveal.
          revealedWaveIds: bootRevealed,
          hidden: {
            photoIds: Array.isArray(hidden?.photoIds) ? hidden.photoIds : [],
            waveIds: bootHiddenWaveIds,
          },
          waves: bootWaves,
          wavesKnown: Array.isArray(savedWaves),
          planetWaves: bootPlanet.planetWaves,
          planetWavesKnown: bootPlanet.planetWavesKnown,
        }));
        if (bootPlanet.planetWavesKnown) {
          replacePlanetWaveCatalog(bootPlanet.planetWaves);
        }
        save("profile");
        if (seedExistingWavesAsOpened) save("seen");
        save("ripples");
        save("revealed");
        diagnostics.mark("ready_committed");
        // Prefetch All Waves as soon as local cache is on screen — do not wait
        // for Planet tab focus or for inbox / My Waves sync to finish.
        // Wait for a fresh Clerk token first so a stale post-update JWT cannot
        // 401 the listing and look like an empty globe.
        void waitForBootToken(getToken).then((hasToken) => {
          if (hasToken && stillCurrent()) void refreshPlanetWavesRef.current();
        });

        if (profile.countryCode) {
          if (stillCurrent()) {
            setBoot("idle");
            setBootDetail(null);
          }
        } else {
          let leaveCountryChecking = false;
          const hasToken = await waitForBootToken(getToken);
          if (!hasToken) {
            diagnostics.mark("country_fetch_wait_token");
            leaveCountryChecking = true;
            deferCountryNeeded = true;
            if (stillCurrent()) setBootAttempt((n) => n + 1);
          } else {
            diagnostics.mark("country_fetch_start");
            let fromServer: string | null = null;
            let countryError: string | null = null;
            let countryErrorKind: BackendErrorKind | null = null;
            try {
              fromServer = normalizeCountryCode(
                await withTimeout(
                  backend.getCountry(),
                  BOOT_COUNTRY_TIMEOUT_MS,
                  "Profile request timed out",
                ),
              );
            } catch (error) {
              countryErrorKind = errorKind(error);
              countryError =
                error instanceof Error && error.message
                  ? error.message
                  : "Couldn't reach SameWave";
              if (__DEV__) console.warn("[boot] getCountry failed", error);
            }
            diagnostics.mark("country_fetch_done");
            if (!stillCurrent()) return;
            if (fromServer) {
              commit((current) => ({
                ...current,
                country: "known",
                profile: { ...current.profile, countryCode: fromServer, countrySaved: true },
              }));
              save("profile");
            } else if (countryErrorKind === "signed-out") {
              leaveCountryChecking = true;
              deferCountryNeeded = true;
              if (stillCurrent()) setBootAttempt((n) => n + 1);
            } else {
              commit((current) => ({
                ...current,
                country: "known",
                profile: {
                  ...current.profile,
                  countryCode: fromServer ?? null,
                  countrySaved: fromServer ? true : current.profile.countrySaved,
                },
              }));
              if (!fromServer) save("profile");
              if (countryError && __DEV__) {
                console.warn("[boot] entering app without home country after", countryError);
              }
            }
          }
          if (stillCurrent()) {
            setBoot("idle");
            setBootDetail(null);
          }
          if (leaveCountryChecking) {
            diagnostics.mark("country_fetch_deferred");
          }
        }

        diagnostics.mark("boot_complete");
        void syncNowRef.current({ force: true });

        // Never prompts here: only refreshes the address if notifications are
        // already on in-app and at the OS. Skip register when the person opted out.
        const { readNotificationsEnabled } = await import("@/device/notificationPrefs");
        const wantsPush = await readNotificationsEnabled();
        if (wantsPush) {
          const address = await enablePushes({ ask: false });
          if (address && stillCurrent()) {
            await backend
              .registerPushToken(address, Platform.OS === "ios" ? "ios" : "android")
              .catch(() => undefined);
          }
        }
      } catch (error) {
        if (!stillCurrent()) return;
        console.warn("[boot] failed", error);
        const message =
          error instanceof Error && error.message
            ? error.message
            : "Couldn't finish signing you in. Try again.";
        diagnostics.reportFailure(message);
        setBoot("failed");
        setBootDetail(message);
        commit((current) => ({
          ...current,
          ready: true,
          country: "known",
        }));
      } finally {
        clearTimeout(slowTimer);
        clearTimeout(failTimer);
        if (
          !deferCountryNeeded &&
          stillCurrent() &&
          dataRef.current.ready &&
          dataRef.current.country === "checking"
        ) {
          commit((current) =>
            current.country === "checking" ? { ...current, country: "known" } : current,
          );
          setBoot((current) => (current === "loading" || current === "slow" ? "idle" : current));
        }
      }
    })();
    return () => {
      cancelled = true;
      clearTimeout(slowTimer);
      clearTimeout(failTimer);
    };
  }, [accountId, backend, bootAttempt, commit, getToken, save]);

  // Catch up whenever the app comes back to the front. If OS notifications
  // were granted in Settings (S25-style missing token), register immediately.
  useEffect(() => {
    const subscription = NativeAppState.addEventListener("change", (state) => {
      if (state !== "active") return;
      setNow(Date.now());
      void import("@/core/dailyTopicOverrideClient").then(({ refreshDailyTopicOverrideOnForeground }) => {
        refreshDailyTopicOverrideOnForeground();
      });
      void getToken({ fresh: true }).finally(() => {
        void syncNow();
      });
      void (async () => {
        try {
          const { readNotificationsEnabled } = await import(
            "@/device/notificationPrefs"
          );
          if (!(await readNotificationsEnabled())) return;
          if ((await pushPermission()) !== "granted") return;
          const address = await enablePushes({ ask: false });
          if (!address) return;
          await backend
            .registerPushToken(address, Platform.OS === "ios" ? "ios" : "android")
            .catch(() => undefined);
        } catch {
          /* best-effort */
        }
      })();
    });
    return () => subscription.remove();
  }, [backend, getToken, syncNow]);

  useEffect(() => {
    configureForegroundPushes();
    return listenForPushes({
      onArrive: (target) => {
        // Foreground Wave: route to the reveal (or show the system banner via handler).
        if (target.waveId || (target.photoA && target.photoB)) {
          setPushTarget(target);
        }
        void syncNow({ force: true });
      },
      onOpen: (target) => {
        setPushTarget(target);
        void syncNow({ force: true });
      },
    });
  }, [syncNow]);

  const visibleWaves = useMemo(() => {
    const hiddenWaves = new Set(data.hidden.waveIds);
    const hiddenPhotos = new Set(data.hidden.photoIds);
    const next = data.waves
      .filter((w) => !hiddenWaves.has(w.id) && !hiddenPhotos.has(w.mine.photoId))
      .map((wave) => {
        const uri = resolveWaveMineDisplayUri(wave, data.ripples);
        if (uri === wave.mine.uri) return wave;
        // Trace after commit — calling during useMemo tripped WavePhotoTraceOverlay.
        if (
          wave.mine.uri &&
          !uriBelongsToPhoto(wave.mine.uri, wave.mine.photoId, data.ripples)
        ) {
          queueMicrotask(() => {
            traceWavePhoto("visibleWaves.stripBleed", {
              waveId: wave.id,
              minePhotoId: wave.mine.photoId,
              uri: wave.mine.uri,
              detail: `display → ${uri ?? "null"}`,
              rejected: true,
            });
          });
        }
        return { ...wave, mine: { ...wave.mine, uri } };
      });
    return sortWaves(next, rememberedWaveAtRef.current);
  }, [data.waves, data.hidden, data.ripples]);

  const wavesForUnopened = useMemo(() => {
    const merged = demoInboxBuildEnabled()
      ? mergeDemoInboxWaves(visibleWaves)
      : visibleWaves;
    return sortWaves(dedupeWavesByPhotoPair(merged));
  }, [visibleWaves]);

  const newWaves = useMemo(
    () => unseenWaves(wavesForUnopened, data.seenWaveIds, data.profile.baselineAt),
    [wavesForUnopened, data.seenWaveIds, data.profile.baselineAt],
  );

  const pendingReveal = useMemo(
    () => unrevealedWaves(visibleWaves, data.revealedWaveIds, data.profile.baselineAt),
    [visibleWaves, data.revealedWaveIds, data.profile.baselineAt],
  );

  const travelling = useMemo(
    () => travellingRipple(data.ripples, visibleWaves, now),
    [data.ripples, visibleWaves, now],
  );

  const history = useMemo(() => {
    const hiddenPhotos = new Set(data.hidden.photoIds);
    return photoHistory(data.ripples, data.waves).filter((p) => !hiddenPhotos.has(p.photoId));
  }, [data.ripples, data.waves, data.hidden]);

  const setCountry = useCallback(
    async (countryCode: string) => {
      const code = normalizeCountryCode(countryCode);
      if (!code) return;
      commit((current) => ({
        ...current,
        country: "known",
        profile: { ...current.profile, countryCode: code, countrySaved: false },
      }));
      save("profile");
      try {
        await backend.setCountry(code);
        commit((current) =>
          current.profile.countryCode === code
            ? { ...current, profile: { ...current.profile, countrySaved: true } }
            : current,
        );
        save("profile");
      } catch {
        // Kept on the device and sent again on the next sync.
      }
    },
    [backend, commit, save],
  );

  const sendRipple = useCallback(
    async (draft: RippleDraft): Promise<Ripple> => {
      // Feeling is preset-only. Topic may be official or a Something else suggestion.
      const emotion = emotionFor(draft.emotion)?.id ?? null;
      const officialTopic = topicFor(draft.topic)?.id ?? null;
      const suggestionLabel = isTopicSuggestion(draft.topic)
        ? topicSuggestionLabel(draft.topic)
        : null;
      if (!emotion || (!officialTopic && !suggestionLabel)) {
        throw new Error("Choose a Feeling and a Topic from the list before uploading.");
      }
      if (suggestionLabel) {
        await enqueueTopicSuggestion(suggestionLabel).catch(() => undefined);
      }
      const forAccount = dataRef.current.accountId;
      const countryCode = dataRef.current.profile.countryCode;
      const [encoded, locatedCountryCode, recording] = await Promise.all([
        encodeForUpload(draft.photo.uri),
        draft.photo.coords != null
          ? countryAt(draft.photo.coords)
          : draft.photo.source === "camera"
            ? countryHere({ timeoutMs: CAPTURE_FIX_TIMEOUT_MS })
            : Promise.resolve(null),
        draft.recording
          ? readFileBase64(draft.recording.uri)
              .then((base64) => ({ base64, mime: draft.recording?.mime ?? "audio/mp4" }))
              .catch(() => null)
          : Promise.resolve(null),
      ]);
      // GPS required — never fall back to profile home for capture country.
      let captureCountryCode: string;
      let captureCountrySource: "gps" | "photo";
      try {
        ({ captureCountryCode, captureCountrySource } = requireGpsCaptureCountry({
          photoSource: draft.photo.source,
          hasCoords: Boolean(draft.photo.coords),
          locatedCountryCode,
        }));
      } catch (error) {
        if (draft.photo.source === "camera") {
          throw new PhotoGpsRequiredError(UPLOAD_LOCATION_NEEDED_MESSAGE);
        }
        throw error;
      }
      const localUri = await keepRipplePhoto(encoded);
      let sent;
      try {
        sent = await backend.sendRipple({
          displayBase64: encoded.displayBase64,
          previewBase64: encoded.previewBase64,
          countryCode,
          captureCountryCode,
          captureCountrySource,
          capturedAt: draft.photo.takenAt,
          emotion,
          song: draft.song,
          // Official theme only — suggestions travel as topicSuggestion so they
          // never score in candidate matching.
          topic: officialTopic,
          topicSuggestion: suggestionLabel,
          recording,
          localUri: localUri ?? draft.photo.uri,
        });
      } catch (error) {
        await removeRipplePhoto(localUri);
        throw error;
      }
      const localTopic =
        officialTopic ??
        (suggestionLabel ? encodeTopicSuggestion(suggestionLabel) : null);
      const ripple = newRipple({
        photoId: sent.photoId,
        sentAt: new Date().toISOString(),
        localUri,
        countryCode: captureCountryCode ?? countryCode,
        captureCountrySource,
        emotion,
        topic: localTopic,
        vibe: draft.song ?? emotion,
        hasRecording: recording !== null,
        // Matching theme is official only; suggestions keep empty server theme.
        theme: officialTopic ?? "",
        tags: sent.tags,
        subjects: sent.subjects,
      });
      if (dataRef.current.accountId === forAccount) {
        commit((current) => ({
          ...current,
          ripples: mergeRipples(
            [ripple],
            current.ripples.map((r) => ({ ...r, reach: emptyReach() })),
          ),
        }));
        save("ripples");
        setNow(Date.now());
        setSentThisSession(true);
        // Upload opens Match next — do not arm "Your Ripple is out there" yet.
        // Splash flags arm in markPostSendRippleOffered when they Offer a Ripple.
        void syncNow({ force: true });
      }
      return ripple;
    },
    [backend, commit, save, syncNow],
  );

  const markPostSendRippleOffered = useCallback(() => {
    setPostSendRippleOffered(true);
    setPostSendWaiting(true);
  }, []);

  const dismissPostSendWaiting = useCallback(() => {
    setPostSendWaiting(false);
    setPostSendRippleOffered(false);
  }, []);

  /** Home blur: clear photo-only wait; never wipe Ripple-sent rings confirmation. */
  const dismissHomePhotoWaiting = useCallback(() => {
    setPostSendRippleOffered((offered) => {
      if (offered) return true;
      setPostSendWaiting(false);
      return false;
    });
  }, []);

  const dismissRippleSentWaiting = useCallback(() => {
    setPostSendRippleOffered((offered) => {
      if (!offered) return false;
      setPostSendWaiting(false);
      return false;
    });
  }, []);

  const recordMatchSeen = useCallback(
    (myPhotoId: string, theirIds: readonly string[]) => {
      if (!theirIds.length) return;
      commit((current) => ({
        ...current,
        ripples: current.ripples.map((r) =>
          r.photoId === myPhotoId
            ? {
                ...r,
                reach: {
                  ...r.reach,
                  offeredIds: [...new Set([...r.reach.offeredIds, ...theirIds])],
                },
              }
            : r,
        ),
      }));
      save("ripples");
    },
    [commit, save],
  );

  const finishMatchLook = useCallback(
    (myPhotoId: string, theirIds: readonly string[]) => {
      commit((current) => ({
        ...current,
        ripples: current.ripples.map((r) =>
          r.photoId === myPhotoId ? withReachPass(r, theirIds, Date.now()) : r,
        ),
      }));
      save("ripples");
    },
    [commit, save],
  );

  const rememberWave = useCallback(
    (wave: Wave) => {
      if (!wave?.id || !wave.mine?.photoId || !wave.theirs?.photoId) return;
      stampRememberedWave(wave);
      const ripples = dataRef.current.ripples;
      // Reject candidate URIs owned by a different Ripple (last-capture bleed).
      const mineUri = pinMineUriForRemember(
        wave.mine.photoId,
        wave.mine.uri,
        wave.mine.uri,
        ripples,
      );
      if (
        wave.mine.uri &&
        mineUri !== wave.mine.uri &&
        !uriBelongsToPhoto(wave.mine.uri, wave.mine.photoId, ripples)
      ) {
        traceWavePhoto("rememberWave.rejectForeignUri", {
          waveId: wave.id,
          minePhotoId: wave.mine.photoId,
          uri: wave.mine.uri,
          detail: `pinned → ${mineUri ?? "null"}`,
          rejected: true,
        });
      } else {
        traceWavePhoto("rememberWave", {
          waveId: wave.id,
          minePhotoId: wave.mine.photoId,
          uri: mineUri,
        });
      }
      const enriched: Wave = {
        ...wave,
        // Never stamp catch time as wall-clock now for existing Waves —
        // that pinned old Waves far left after open/remember. Grace keep
        // uses rememberedWaveAtRef; strip order uses server formedAt only.
        formedAt: wave.formedAt ?? null,
        mine: { ...wave.mine, uri: mineUri },
      };
      commit((current) => ({
        ...current,
        waves: upsertWave(current.waves, enriched),
        wavesKnown: true,
      }));
      save("waves");
      traceWaveList("rememberWave", {
        waveId: wave.id,
        mergedIds: [wave.id],
        detail: `formedAt=${enriched.formedAt ?? "null"}`,
      });
    },
    [commit, save, stampRememberedWave],
  );

  const markSelfAcceptedWaveQuiet = useCallback(
    (wave: Pick<Wave, "id" | "mine" | "theirs">) => {
      const nextSeen = appendWaveSeenTokens(dataRef.current.seenWaveIds, wave);
      const prior = dataRef.current.seenWaveIds;
      if (nextSeen.length === prior.length && nextSeen.every((id, i) => id === prior[i])) {
        return;
      }
      commit((current) => ({ ...current, seenWaveIds: nextSeen }));
      save("seen");
    },
    [commit, save],
  );

  const respondToOffer = useCallback(
    async (offerId: string, verdict: "same" | "different") => {
      const applyLocalInboxVerdict = (formed: Wave | null) => {
        commit((current) => {
          const without = current.offers.filter((o) => o.id !== offerId);
          if (!formed) {
            return { ...current, offers: without, offersKnown: true };
          }
          const enriched: Wave = {
            ...formed,
            formedAt: new Date().toISOString(),
            startedByMe: false,
          };
          return {
            ...current,
            offers: without,
            offersKnown: true,
            waves: upsertWave(current.waves, enriched),
            wavesKnown: true,
          };
        });
        if (formed) {
          const quiet: Wave = {
            ...formed,
            formedAt: formed.formedAt ?? new Date().toISOString(),
            startedByMe: false,
          };
          markSelfAcceptedWaveQuiet(quiet);
          save("waves");
        }
      };

      if (isDemoOfferId(offerId)) {
        resolveDemoOffer(offerId, verdict === "same" ? "accepted" : "dismissed");
        const formed = verdict === "same" ? demoWaveAfterAccept(offerId) : null;
        if (formed) stampRememberedWave(formed);
        applyLocalInboxVerdict(formed);
        return;
      }

      // Preview inbox fixture — no server write; local Wave after match-back.
      if (isPreviewOfferId(offerId)) {
        resolvePreviewOffer(
          offerId,
          verdict === "same" ? "accepted" : "dismissed",
        );
        const formed =
          verdict === "same" ? previewWaveAfterAccept(offerId) : null;
        if (formed) stampRememberedWave(formed);
        applyLocalInboxVerdict(formed);
        return;
      }

      const offerSnapshot =
        dataRef.current.offers.find((o) => o.id === offerId) ?? null;
      if (verdict === "same") await backend.acceptOffer(offerId);
      else await backend.dismissOffer(offerId);
      // Optimistic: drop the offer and pin a catch-now Wave on the far left
      // before /echoes/mine returns (echo id survives pending → mutual).
      let optimistic: Wave | null = null;
      if (verdict === "same" && offerSnapshot) {
        const pinned: Wave = {
          id: offerId,
          formedAt: new Date().toISOString(),
          startedByMe: false,
          mine: {
            photoId: offerSnapshot.myPhotoId,
            uri: offerSnapshot.myUri ?? null,
            countryCode: null,
            captureCountryCode: null,
            countrySource: null,
            takenAt: null,
            theme: null,
            emotion: null,
          },
          theirs: {
            photoId: offerSnapshot.theirPhotoId,
            uri: offerSnapshot.theirUri ?? null,
            countryCode: offerSnapshot.theirCountryCode ?? null,
            captureCountryCode: offerSnapshot.theirCountryCode ?? null,
            countrySource: null,
            takenAt: null,
            theme: offerSnapshot.theirTopic ?? null,
            emotion: offerSnapshot.theirEmotion ?? null,
          },
        };
        optimistic = pinned;
        stampRememberedWave(pinned);
        markSelfAcceptedWaveQuiet(pinned);
      }
      const pinnedWave = optimistic;
      commit((current) => {
        const without = current.offers.filter((o) => o.id !== offerId);
        if (!pinnedWave) return { ...current, offers: without };
        return {
          ...current,
          offers: without,
          waves: upsertWave(current.waves, pinnedWave),
          wavesKnown: true,
        };
      });
      if (verdict === "same") {
        try {
          const waves = await backend.listWaves();
          const cached = await withCachedPhotos(waves);
          // Stamp every newly present remote Wave so a follow-up stale shorter
          // listWaves cannot wipe the just-accepted row from Waves caught.
          for (const wave of cached) {
            if (!dataRef.current.waves.some((w) => w.id === wave.id)) {
              stampRememberedWave(wave);
            }
          }
          commit((current) => ({
            ...current,
            waves: mergeIncomingWaves(current.waves, cached),
            wavesKnown: true,
          }));
          save("waves");
        } catch {
          // Offer already removed; optimistic Wave stays until next sync.
          save("waves");
        }
      }
    },
    [
      backend,
      commit,
      markSelfAcceptedWaveQuiet,
      mergeIncomingWaves,
      save,
      stampRememberedWave,
    ],
  );

  const undoWave = useCallback(
    async (waveId: string) => {
      if (!waveId) return;
      const existing = dataRef.current.waves.find((w) => w.id === waveId) ?? null;
      const pairKey = existing ? wavePhotoPairKey(existing) : null;

      // Preview sample Wave — local only; restore Make a wave row.
      const previewOfferId = undoPreviewWave(waveId);
      if (previewOfferId) {
        rememberedWaveAtRef.current.delete(waveId);
        if (pairKey) rememberedPairKeysRef.current.delete(pairKey);
        persistRememberedWaves();
        commit((current) => ({
          ...current,
          waves: current.waves.filter((w) => w.id !== waveId),
          wavesKnown: true,
          offersKnown: true,
        }));
        save("waves");
        return;
      }

      await backend.undoWave(waveId);

      // Drop local protect stamps so mergeWaves cannot resurrect the Wave.
      rememberedWaveAtRef.current.delete(waveId);
      if (pairKey) rememberedPairKeysRef.current.delete(pairKey);
      persistRememberedWaves();

      commit((current) => ({
        ...current,
        waves: current.waves.filter((w) => w.id !== waveId),
        wavesKnown: true,
      }));
      save("waves");

      try {
        const [offers, waves, sentRipples] = await Promise.all([
          backend.listOffers(),
          backend.listWaves(),
          backend.listSentRipples(),
        ]);
        const cached = await withCachedPhotos(waves);
        commit((current) => ({
          ...current,
          offers: sortOffers(offers),
          offersKnown: true,
          sentRipples,
          sentRipplesKnown: true,
          // Force-drop again after merge so grace/protect cannot bring it back.
          waves: mergeIncomingWaves(
            current.waves.filter((w) => w.id !== waveId),
            cached.filter((w) => w.id !== waveId),
          ).filter((w) => w.id !== waveId),
          wavesKnown: true,
        }));
        save("waves");
      } catch {
        // Local drop already applied; next sync refreshes inbox.
      }
    },
    [backend, commit, mergeIncomingWaves, persistRememberedWaves, save],
  );

  const waveForSeenMark = useCallback((waveId: string) => {
    const local = dataRef.current.waves.find((w) => w.id === waveId);
    if (local) return local;
    if (!demoInboxBuildEnabled()) return null;
    return mergeDemoInboxWaves(dataRef.current.waves).find((w) => w.id === waveId) ?? null;
  }, []);

  const markWaveSeen = useCallback(
    (waveId: string) => {
      if (!waveId) return;
      const existing = waveForSeenMark(waveId);
      if (existing) stampRememberedWave(existing);
      else {
        rememberedWaveAtRef.current.set(waveId, Date.now());
        persistRememberedWaves();
      }
      const seen = dataRef.current.seenWaveIds;
      const next = existing ? appendWaveSeenTokens(seen, existing) : [...seen, waveId];
      if (next.length === seen.length && next.every((id, i) => id === seen[i])) return;
      commit((current) => ({ ...current, seenWaveIds: next }));
      save("seen");
    },
    [commit, persistRememberedWaves, save, stampRememberedWave, waveForSeenMark],
  );

  const markAllUnopenedWavesSeen = useCallback(() => {
    const merged = demoInboxBuildEnabled()
      ? dedupeWavesByPhotoPair(mergeDemoInboxWaves(dataRef.current.waves))
      : dedupeWavesByPhotoPair(dataRef.current.waves);
    const next = markUnopenedWavesSeen(
      merged,
      dataRef.current.seenWaveIds,
      dataRef.current.profile.baselineAt,
    );
    const prior = dataRef.current.seenWaveIds;
    if (next.length === prior.length && next.every((id, i) => id === prior[i])) return;
    commit((current) => ({ ...current, seenWaveIds: next }));
    save("seen");
  }, [commit, save]);

  const markWaveRevealed = useCallback(
    (waveId: string) => {
      if (!waveId) return;
      const existing = waveForSeenMark(waveId);
      if (existing) stampRememberedWave(existing);
      else {
        rememberedWaveAtRef.current.set(waveId, Date.now());
        persistRememberedWaves();
      }
      if (dataRef.current.revealedWaveIds.includes(waveId)) return;
      commit((current) => ({
        ...current,
        revealedWaveIds: withRevealedWaveId(current.revealedWaveIds, waveId),
      }));
      save("revealed");
    },
    [commit, persistRememberedWaves, save, stampRememberedWave, waveForSeenMark],
  );

  const shouldRevealWaveId = useCallback(
    (waveId: string) =>
      Boolean(waveId) && !dataRef.current.revealedWaveIds.includes(waveId),
    [],
  );

  const ensureRippleForMatch = useCallback(
    (input: {
      photoId: string;
      sentAt?: string | null;
      theme?: string | null;
      tags?: readonly string[];
      subjects?: readonly string[];
      emotion?: string | null;
      musicGenre?: string | null;
    }) => {
      const photoId = input.photoId.trim();
      if (!photoId) return;
      const existing = dataRef.current.ripples.find((r) => r.photoId === photoId);
      if (existing) {
        // Refresh matching metadata from the server when present; keep reach + localUri.
        const theme = input.theme?.trim() || existing.theme;
        const tags = input.tags ? [...input.tags] : existing.tags;
        const subjects = input.subjects ? [...input.subjects] : existing.subjects;
        const emotion = input.emotion ?? existing.emotion;
        const vibe = input.musicGenre ?? existing.vibe;
        if (
          theme === existing.theme &&
          emotion === existing.emotion &&
          vibe === existing.vibe &&
          tags.join("\0") === existing.tags.join("\0") &&
          subjects.join("\0") === existing.subjects.join("\0")
        ) {
          return;
        }
        commit((current) => ({
          ...current,
          ripples: current.ripples.map((r) =>
            r.photoId === photoId
              ? {
                  ...r,
                  theme,
                  tags,
                  subjects,
                  emotion,
                  topic: theme || r.topic,
                  vibe,
                }
              : r,
          ),
        }));
        save("ripples");
        return;
      }
      const ripple = newRipple({
        photoId,
        sentAt: input.sentAt?.trim() || new Date().toISOString(),
        localUri: null,
        countryCode: dataRef.current.profile.countryCode,
        emotion: input.emotion ?? null,
        topic: input.theme?.trim() || null,
        vibe: input.musicGenre ?? input.emotion ?? null,
        hasRecording: false,
        theme: input.theme?.trim() || "",
        tags: input.tags ? [...input.tags] : [],
        subjects: input.subjects ? [...input.subjects] : [],
      });
      commit((current) => ({
        ...current,
        ripples: mergeRipples([ripple], current.ripples),
        hidden: {
          ...current.hidden,
          photoIds: current.hidden.photoIds.filter((id) => id !== photoId),
        },
      }));
      save("ripples");
      save("hidden");
    },
    [commit, save],
  );

  const deletePhoto = useCallback(
    async (photoId: string) => {
      let serverGone = false;
      try {
        await backend.deletePhoto(photoId);
      } catch (error) {
        // Already missing on the server — still clear the local ledger.
        if (errorKind(error) === "not-found") serverGone = true;
        else throw error;
      }
      const ripple = dataRef.current.ripples.find((r) => r.photoId === photoId);
      commit((current) => ({
        ...current,
        ripples: current.ripples.filter((r) => r.photoId !== photoId),
        hidden: {
          ...current.hidden,
          photoIds: [...new Set([...current.hidden.photoIds, photoId])],
        },
      }));
      save("ripples");
      save("hidden");
      await removeRipplePhoto(ripple?.localUri ?? null);
      if (serverGone && __DEV__) {
        console.warn("[deletePhoto] server already missing", photoId);
      }
    },
    [backend, commit, save],
  );

  const removeUpload = useCallback(
    async (photoId: string) => {
      if (demoInboxBuildEnabled() && isDemoPhotoId(photoId)) {
        removeDemoUpload(photoId);
      } else {
        try {
          await backend.removeUpload(photoId);
        } catch (error) {
          if (errorKind(error) !== "not-found") throw error;
        }
      }
      const ripple = dataRef.current.ripples.find((r) => r.photoId === photoId);
      commit((current) => ({
        ...current,
        ripples: current.ripples.filter((r) => r.photoId !== photoId),
        offers: current.offers.filter((o) => o.myPhotoId !== photoId),
        hidden: {
          ...current.hidden,
          photoIds: [...new Set([...current.hidden.photoIds, photoId])],
        },
      }));
      save("ripples");
      save("hidden");
      await removeRipplePhoto(ripple?.localUri ?? null);
    },
    [backend, commit, save],
  );

  const deleteAccount = useCallback(async () => {
    await backend.deleteAccount();
    const localUris = dataRef.current.ripples.map((r) => r.localUri);
    commit((current) => ({
      ...current,
      ripples: [],
      waves: [],
      planetWaves: [],
      planetWavesKnown: true,
      offers: [],
      sentRipples: [],
      wavesKnown: true,
      offersKnown: true,
      sentRipplesKnown: true,
      seenWaveIds: [],
      revealedWaveIds: [],
      hidden: { photoIds: [], waveIds: [] },
      postSendWaiting: false,
      postSendRippleOffered: false,
    }));
    save("ripples");
    save("waves");
    save("planetWaves");
    save("seen");
    save("revealed");
    save("hidden");
    clearPlanetWaveCatalog();
    await Promise.all(localUris.map((uri) => removeRipplePhoto(uri ?? null)));
  }, [backend, commit, save]);

  const reportWave = useCallback(
    async (wave: Wave, reason: string) => {
      await backend.reportPhoto(wave.theirs.photoId, reason);
      commit((current) => ({
        ...current,
        hidden: { ...current.hidden, waveIds: [...new Set([...current.hidden.waveIds, wave.id])] },
      }));
      save("hidden");
    },
    [backend, commit, save],
  );

  const askForPushes = useCallback(async (): Promise<PushPermission> => {
    commit((current) => ({ ...current, profile: { ...current.profile, pushAsked: true } }));
    save("profile");
    const { readNotificationsEnabled } = await import("@/device/notificationPrefs");
    if (!(await readNotificationsEnabled())) {
      return pushPermission();
    }
    const address = await enablePushes({ ask: true });
    if (address) {
      await backend
        .registerPushToken(address, Platform.OS === "ios" ? "ios" : "android")
        .catch(() => undefined);
    }
    return pushPermission();
  }, [backend, commit, save]);

  const presentPushDeniedNudge = useCallback(async (): Promise<void> => {
    if (pushDeniedNudgeVisible) return;
    const stored = await readPushDeniedNudgeState();
    const now = Date.now();
    if (!shouldOfferPushDeniedNudge(stored, now)) return;
    const next = afterPushDeniedNudgeShown(stored, now);
    await writePushDeniedNudgeState(next);
    setPushDeniedNudgeVisible(true);
  }, [pushDeniedNudgeVisible]);

  const dismissPushDeniedNudge = useCallback(
    async (action: "open-settings" | "not-now"): Promise<void> => {
      setPushDeniedNudgeVisible(false);
      if (action !== "not-now") return;
      const stored = await readPushDeniedNudgeState();
      await writePushDeniedNudgeState(afterPushDeniedNotNow(stored));
    },
    [],
  );

  /**
   * post-ripple: undetermined → system prompt (once); denied → settings nudge.
   * waves: denied nudge only when push was already asked (never first launch).
   */
  const considerPushPrompt = useCallback(
    async (trigger: "post-ripple" | "waves"): Promise<void> => {
      if (!data.ready || pushPromptBusyRef.current || pushDeniedNudgeVisible) return;
      pushPromptBusyRef.current = true;
      try {
        const { readNotificationsEnabled } = await import(
          "@/device/notificationPrefs"
        );
        if (!(await readNotificationsEnabled())) return;

        let perm = await pushPermission();
        if (perm === "granted") {
          const address = await enablePushes({ ask: false });
          if (address) {
            await backend
              .registerPushToken(
                address,
                Platform.OS === "ios" ? "ios" : "android",
              )
              .catch(() => undefined);
          }
          return;
        }

        if (perm === "undetermined") {
          if (trigger !== "post-ripple") return;
          if (data.profile.pushAsked) return;
          perm = await askForPushes();
          if (perm === "denied") await presentPushDeniedNudge();
          return;
        }

        if (perm !== "denied") return;
        // Never on first launch / before the first Ripple prompt path.
        if (!data.profile.pushAsked && trigger === "waves") return;
        if (!data.profile.pushAsked && trigger === "post-ripple") {
          // Mark asked without a system sheet (already denied) so Waves can nudge later.
          commit((current) => ({
            ...current,
            profile: { ...current.profile, pushAsked: true },
          }));
          save("profile");
        }
        await presentPushDeniedNudge();
      } finally {
        pushPromptBusyRef.current = false;
      }
    },
    [
      askForPushes,
      backend,
      commit,
      data.profile.pushAsked,
      data.ready,
      presentPushDeniedNudge,
      pushDeniedNudgeVisible,
      save,
    ],
  );

  const clearPushTarget = useCallback(() => setPushTarget(null), []);

  const ownedPhotoIds = useMemo(
    () => viewerOwnedPhotoIds(data.ripples, data.serverOwnedPhotoIds),
    [data.ripples, data.serverOwnedPhotoIds],
  );

  const value = useMemo<AppStateValue>(
    () => ({
      ready: data.ready,
      country: data.country,
      countryCode: data.profile.countryCode,
      boot,
      bootDetail,
      retryBoot,
      waves: visibleWaves,
      wavesKnown: data.wavesKnown,
      planetWaves: data.planetWaves,
      planetWavesKnown: data.planetWavesKnown,
      refreshPlanetWaves,
      offers: data.offers,
      offersKnown: data.offersKnown,
      sentRipples: data.sentRipples,
      sentRipplesKnown: data.sentRipplesKnown,
      ownedPhotoIds,
      respondToOffer,
      undoWave,
      rememberWave,
      newWaves,
      seenWaveIds: data.seenWaveIds,
      unrevealedWaves: pendingReveal,
      markWaveRevealed,
      shouldRevealWave: shouldRevealWaveId,
      travelling,
      ripples: data.ripples,
      history,
      sync: data.sync,
      backend,
      pushTarget,
      clearPushTarget,
      setCountry,
      sendRipple,
      postSendWaiting,
      postSendRippleOffered,
      sentThisSession,
      markPostSendRippleOffered,
      dismissPostSendWaiting,
      dismissHomePhotoWaiting,
      dismissRippleSentWaiting,
      syncNow,
      purgePreviewOnlyWaves,
      recordMatchSeen,
      finishMatchLook,
      markWaveSeen,
      markAllUnopenedWavesSeen,
      ensureRippleForMatch,
      deletePhoto,
      removeUpload,
      deleteAccount,
      reportWave,
      shouldAskForPushes: data.ready && !data.profile.pushAsked && sentThisSession,
      askForPushes,
      considerPushPrompt,
      pushDeniedNudgeVisible,
      dismissPushDeniedNudge,
    }),
    [
      data.ready,
      data.country,
      data.profile.countryCode,
      data.profile.pushAsked,
      data.ripples,
      boot,
      bootDetail,
      retryBoot,
      sentThisSession,
      postSendWaiting,
      postSendRippleOffered,
      markPostSendRippleOffered,
      dismissPostSendWaiting,
      dismissHomePhotoWaiting,
      dismissRippleSentWaiting,
      data.wavesKnown,
      data.planetWaves,
      data.planetWavesKnown,
      refreshPlanetWaves,
      data.offers,
      data.offersKnown,
      data.sentRipples,
      data.sentRipplesKnown,
      ownedPhotoIds,
      data.sync,
      respondToOffer,
      undoWave,
      rememberWave,
      visibleWaves,
      newWaves,
      data.seenWaveIds,
      pendingReveal,
      markWaveRevealed,
      shouldRevealWaveId,
      travelling,
      history,
      backend,
      pushTarget,
      clearPushTarget,
      setCountry,
      sendRipple,
      syncNow,
      purgePreviewOnlyWaves,
      recordMatchSeen,
      finishMatchLook,
      markWaveSeen,
      markAllUnopenedWavesSeen,
      ensureRippleForMatch,
      deletePhoto,
      removeUpload,
      deleteAccount,
      reportWave,
      askForPushes,
      considerPushPrompt,
      pushDeniedNudgeVisible,
      dismissPushDeniedNudge,
    ],
  );

  return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>;
}
