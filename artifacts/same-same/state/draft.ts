/**
 * Shared draft for the next Ripple — one source of truth for Home → camera
 * and the Ripple tab compose screen. Photo URIs stay out of navigation links.
 *
 * When the Daily topic button starts the flow, the topic is locked for the
 * whole capture → compose → send path.
 *
 * Feeling ids are presets only. Topics may be an official preset id or a
 * free-text suggestion (`s:…`) from Something else — suggestions never match.
 */
import { emotionFor } from "@/data/emotions";
import { isTopicSuggestion, topicFor } from "@/data/topics";
import type { ChosenPhoto } from "@/device/photos";
import type { Recording } from "@/components/SoundRecorder";

export type RippleComposeDraft = {
  photo: ChosenPhoto | null;
  emotion: string | null;
  topic: string | null;
  topicLocked: boolean;
  /**
   * True only when Home's "Today's topic" button started this loop.
   * Independent of a locked topic set any other way.
   */
  todaysTopicFlow: boolean;
  song: string | null;
  songTouched: boolean;
  recording: Recording | null;
};

let draft: RippleComposeDraft = {
  photo: null,
  emotion: null,
  topic: null,
  topicLocked: false,
  todaysTopicFlow: false,
  song: null,
  songTouched: false,
  recording: null,
};

/** Survives web remounts during Home → capture → compose → Match. */
const FLOW_SESSION_KEY = "sw.todaysTopicFlowTopicId";

function readFlowSession(): string | null {
  try {
    if (typeof sessionStorage === "undefined") return null;
    return sessionStorage.getItem(FLOW_SESSION_KEY);
  } catch {
    return null;
  }
}

function writeFlowSession(topicId: string | null): void {
  try {
    if (typeof sessionStorage === "undefined") return;
    if (topicId) sessionStorage.setItem(FLOW_SESSION_KEY, topicId);
    else sessionStorage.removeItem(FLOW_SESSION_KEY);
  } catch {
    // Private mode / non-DOM — in-memory draft is enough.
  }
}

/** Rehydrate the Home Today's topic gate after a web remount. */
function hydrateTodaysTopicFlow(): void {
  if (draft.todaysTopicFlow && draft.topic) return;
  const stored = readFlowSession();
  if (!stored) return;
  const presetId = topicFor(stored)?.id ?? null;
  if (!presetId) {
    writeFlowSession(null);
    return;
  }
  draft = {
    ...draft,
    topic: presetId,
    topicLocked: true,
    todaysTopicFlow: true,
  };
}

const listeners = new Set<() => void>();

function publish(): void {
  for (const listener of listeners) listener();
}

/** Subscribe to draft changes (photo / feeling / moment / sound). */
export function subscribeDraft(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Snapshot for `useSyncExternalStore`. MUST return the same reference until
 * a setter publishes — spreading a fresh object here causes
 * "Maximum update depth exceeded" on the Ripple tab.
 */
export function getDraft(): RippleComposeDraft {
  hydrateTodaysTopicFlow();
  return draft;
}

export function setDraftPhoto(photo: ChosenPhoto | null): void {
  if (draft.photo === photo) return;
  draft = { ...draft, photo };
  publish();
}

/** Merge GPS into the current draft photo (camera snap-first path). */
export function patchDraftPhotoCoords(
  coords: ChosenPhoto["coords"],
): void {
  if (!draft.photo || !coords) return;
  if (
    draft.photo.coords?.latitude === coords.latitude &&
    draft.photo.coords?.longitude === coords.longitude
  ) {
    return;
  }
  draft = { ...draft, photo: { ...draft.photo, coords } };
  publish();
}

/** Leave Today's topic flow — topic becomes editable again. */
export function exitTodaysTopicFlow(): void {
  if (!draft.todaysTopicFlow && !draft.topicLocked) return;
  draft = {
    ...draft,
    topic: null,
    topicLocked: false,
    todaysTopicFlow: false,
  };
  writeFlowSession(null);
  publish();
}

export function getDraftPhoto(): ChosenPhoto | null {
  return draft.photo;
}

/**
 * Pre-select a Topic. Pass `{ locked: true }` for today's Daily flow so
 * compose hides the picker and always sends that topic.
 * Pass `{ fromTodaysTopic: true }` only from Home's Today's topic button.
 */
export function setDraftTopic(
  topicId: string | null,
  options?: { locked?: boolean; fromTodaysTopic?: boolean },
): void {
  // Official preset, free-text suggestion (`s:…`), or clear.
  const nextId =
    topicId === null
      ? null
      : isTopicSuggestion(topicId)
        ? topicId
        : (topicFor(topicId)?.id ?? null);
  // Daily lock only applies to official Topics.
  const topicLocked = nextId !== null && !isTopicSuggestion(nextId) && options?.locked === true;
  const todaysTopicFlow = topicLocked
    ? options?.fromTodaysTopic === true
      ? true
      : draft.todaysTopicFlow
    : false;
  if (
    draft.topic === nextId &&
    draft.topicLocked === topicLocked &&
    draft.todaysTopicFlow === todaysTopicFlow
  ) {
    return;
  }
  draft = {
    ...draft,
    topic: nextId,
    topicLocked,
    todaysTopicFlow,
  };
  writeFlowSession(todaysTopicFlow && nextId && !isTopicSuggestion(nextId) ? nextId : null);
  publish();
}

export function getDraftTopic(): string | null {
  return draft.topic;
}

/** True when the Daily button started this Ripple — topic must not change. */
export function isDraftTopicLocked(): boolean {
  return draft.topicLocked && draft.topic !== null;
}

/** True only for the Home "Today's topic" button entry path. */
export function isTodaysTopicFlow(): boolean {
  hydrateTodaysTopicFlow();
  return draft.todaysTopicFlow && isDraftTopicLocked();
}

export function setDraftEmotion(emotion: string | null): void {
  // Reject anything that isn't a known preset Feeling id.
  const presetId = emotion === null ? null : (emotionFor(emotion)?.id ?? null);
  if (draft.emotion === presetId) return;
  draft = { ...draft, emotion: presetId };
  publish();
}

export function getDraftEmotion(): string | null {
  return draft.emotion;
}

export function setDraftSong(song: string | null, options?: { touched?: boolean }): void {
  const songTouched = options?.touched === true ? true : draft.songTouched;
  if (draft.song === song && draft.songTouched === songTouched) return;
  draft = {
    ...draft,
    song,
    songTouched,
  };
  publish();
}

export function getDraftSong(): string | null {
  return draft.song;
}

export function isDraftSongTouched(): boolean {
  return draft.songTouched;
}

export function setDraftRecording(recording: Recording | null): void {
  if (draft.recording === recording) return;
  draft = { ...draft, recording };
  publish();
}

export function getDraftRecording(): Recording | null {
  return draft.recording;
}

/**
 * After a successful send (or an explicit abandon of the whole draft).
 * Pass `{ keepTodaysTopicFlow: true }` when navigating to Match so the
 * reinforcing heading stays until that loop ends.
 */
export function clearDraft(options?: { keepTodaysTopicFlow?: boolean }): void {
  hydrateTodaysTopicFlow();
  const keep = options?.keepTodaysTopicFlow === true && draft.todaysTopicFlow && draft.topic !== null;
  const topic = keep ? draft.topic : null;
  draft = {
    photo: null,
    emotion: null,
    topic,
    topicLocked: keep,
    todaysTopicFlow: keep,
    song: null,
    songTouched: false,
    recording: null,
  };
  writeFlowSession(keep && topic ? topic : null);
  publish();
}
