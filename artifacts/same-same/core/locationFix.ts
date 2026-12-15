/**
 * Pure helpers for deciding when a GPS fix is fresh enough to use.
 * Kept free of expo-location so unit tests can cover cold-start / late-fix
 * / timeout rules without native modules.
 */

export type FixCoords = { latitude: number; longitude: number };

export type TimedFix = {
  coords: FixCoords;
  /** Epoch ms when the fix was taken (device clock). */
  atMs: number;
  /** GPS accuracy in meters when known. */
  accuracyM?: number | null;
};

/** Last-known / warm-cache age that is still good enough for capture. */
export const FRESH_FIX_MAX_AGE_MS = 2 * 60 * 1000;

/** Broader last-known window used while waiting for a better current fix. */
export const STALE_FIX_MAX_AGE_MS = 30 * 60 * 1000;

/** How long capture waits for a live fix after warm-up has started. */
export const CAPTURE_FIX_TIMEOUT_MS = 12_000;

/** Background warm-up budget when the camera screen opens. */
export const WARM_FIX_TIMEOUT_MS = 8_000;

/** Warm-cache fixes coarser than this are ignored for the fast shutter path. */
export const WARM_FIX_MAX_ACCURACY_M = 2_000;

export function isUsableCoords(
  coords: { latitude?: unknown; longitude?: unknown } | null | undefined,
): coords is FixCoords {
  if (!coords) return false;
  const { latitude, longitude } = coords;
  if (typeof latitude !== "number" || typeof longitude !== "number") return false;
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return false;
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return false;
  // Never treat Null Island as a real capture location.
  if (latitude === 0 && longitude === 0) return false;
  return true;
}

export function isReasonableAccuracy(
  accuracyM: number | null | undefined,
  maxM: number = WARM_FIX_MAX_ACCURACY_M,
): boolean {
  if (accuracyM == null || !Number.isFinite(accuracyM)) return true;
  return accuracyM > 0 && accuracyM <= maxM;
}

export function isFreshFix(
  atMs: number,
  nowMs: number,
  maxAgeMs: number = FRESH_FIX_MAX_AGE_MS,
): boolean {
  if (!Number.isFinite(atMs) || !Number.isFinite(nowMs) || !Number.isFinite(maxAgeMs)) {
    return false;
  }
  const age = nowMs - atMs;
  return age >= 0 && age <= maxAgeMs;
}

/**
 * Prefer a fresh in-memory warm fix, then a fresh last-known, then any
 * current fix, then a still-usable (but older) last-known. Never invents
 * coordinates.
 */
export function pickBestFix(input: {
  nowMs: number;
  warm: TimedFix | null;
  lastKnown: TimedFix | null;
  current: TimedFix | null;
  freshMaxAgeMs?: number;
  staleMaxAgeMs?: number;
}): TimedFix | null {
  const freshMax = input.freshMaxAgeMs ?? FRESH_FIX_MAX_AGE_MS;
  const staleMax = input.staleMaxAgeMs ?? STALE_FIX_MAX_AGE_MS;
  const candidates: TimedFix[] = [];
  for (const fix of [input.warm, input.lastKnown, input.current]) {
    if (fix && isUsableCoords(fix.coords)) candidates.push(fix);
  }
  const fresh = candidates
    .filter((fix) => isFreshFix(fix.atMs, input.nowMs, freshMax))
    .sort((a, b) => b.atMs - a.atMs);
  if (fresh[0]) return fresh[0];
  if (input.current && isUsableCoords(input.current.coords)) return input.current;
  const stale = candidates
    .filter((fix) => isFreshFix(fix.atMs, input.nowMs, staleMax))
    .sort((a, b) => b.atMs - a.atMs);
  return stale[0] ?? null;
}

/** Fast path at shutter: reuse an in-screen warm fix when it is still fresh and accurate. */
export function warmFixReadyForShutter(
  fix: TimedFix | null,
  nowMs: number,
  options?: { freshMaxAgeMs?: number; maxAccuracyM?: number },
): fix is TimedFix {
  if (!fix || !isUsableCoords(fix.coords)) return false;
  const freshMax = options?.freshMaxAgeMs ?? FRESH_FIX_MAX_AGE_MS;
  const maxAccuracy = options?.maxAccuracyM ?? WARM_FIX_MAX_ACCURACY_M;
  return (
    isFreshFix(fix.atMs, nowMs, freshMax) && isReasonableAccuracy(fix.accuracyM, maxAccuracy)
  );
}

/** Status while the shutter waits for GPS (UI copy). */
export const GETTING_LOCATION_MESSAGE = "Getting location…";
