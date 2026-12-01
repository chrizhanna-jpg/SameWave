/**
 * Dev / Expo-preview tracing for Wave top-photo bleed.
 *
 * Flipper and Expo Observe are poor fits for Expo Go (Observe is production
 * metrics; Flipper needs a custom client). This module logs structured events
 * to the Metro console and keeps a short ring buffer for an optional overlay.
 *
 * Enabled when:
 *   - __DEV__ is true, OR
 *   - EXPO_PUBLIC_WAVE_PHOTO_TRACE=1, OR
 *   - EXPO_PUBLIC_TEST_PHOTOS=1 (Expo Go preview script)
 * Disabled in production / store builds (all of the above false).
 */
export type WavePhotoTraceEvent = {
  at: string;
  source: string;
  waveId?: string | null;
  minePhotoId?: string | null;
  uri?: string | null;
  detail?: string;
  rejected?: boolean;
};

const MAX = 40;
const buffer: WavePhotoTraceEvent[] = [];
const listeners = new Set<() => void>();
/** Coalesce subscriber setState off the render path (Chris: WavesScreen warn). */
let notifyScheduled = false;

function notifyListeners(): void {
  if (notifyScheduled) return;
  notifyScheduled = true;
  queueMicrotask(() => {
    notifyScheduled = false;
    for (const listener of listeners) listener();
  });
}

function enabled(): boolean {
  if (typeof process !== "undefined" && process.env.EXPO_PUBLIC_WAVE_PHOTO_TRACE === "1") {
    return true;
  }
  if (typeof process !== "undefined" && process.env.EXPO_PUBLIC_TEST_PHOTOS === "1") {
    return true;
  }
  return typeof __DEV__ !== "undefined" && __DEV__ === true;
}

export function wavePhotoTraceEnabled(): boolean {
  return enabled();
}

export function getWavePhotoTraceEvents(): readonly WavePhotoTraceEvent[] {
  return buffer;
}

export function subscribeWavePhotoTrace(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function clearWavePhotoTrace(): void {
  buffer.length = 0;
  notifyListeners();
}

/**
 * Record a top-photo / mine-uri decision. No-ops in production store builds.
 */
export function traceWavePhoto(
  source: string,
  fields: Omit<WavePhotoTraceEvent, "at" | "source"> = {},
): void {
  if (!enabled()) return;
  const event: WavePhotoTraceEvent = {
    at: new Date().toISOString(),
    source,
    ...fields,
  };
  buffer.push(event);
  if (buffer.length > MAX) buffer.shift();
  // Metro terminal — Chris watches the Expo Go preview log for [wave-photo-trace].
  console.info(
    "[wave-photo-trace]",
    event.source,
    event.rejected ? "REJECT" : "ok",
    {
      waveId: event.waveId ?? null,
      minePhotoId: event.minePhotoId ?? null,
      uri: event.uri ? String(event.uri).slice(0, 96) : null,
      detail: event.detail ?? null,
    },
  );
  notifyListeners();
}
