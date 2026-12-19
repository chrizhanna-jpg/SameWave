/**
 * Which country a photo was taken in. GPS is required for upload: when the
 * phone will not say (permission denied / no fix), the caller must reject
 * the photo — never substitute the user's home country for capture.
 *
 * Camera cold-open: Android often has no last-known fix until the provider
 * warms. We start acquisition when Capture mounts, cache a fix, and at
 * shutter wait with a longer timeout before warning.
 */
import * as Location from "expo-location";
import { Linking, Platform } from "react-native";

import type { CaptureLocationFailureKind } from "@/core/captureLocationMessages";
import { normalizeCountryCode } from "@/data/countries";
import { ensurePhotoLocationRationaleIfNeeded } from "@/device/photoLocationEducation";
import {
  CAPTURE_FIX_TIMEOUT_MS,
  FRESH_FIX_MAX_AGE_MS,
  STALE_FIX_MAX_AGE_MS,
  WARM_FIX_TIMEOUT_MS,
  isUsableCoords,
  pickBestFix,
  warmFixReadyForShutter,
  type FixCoords,
  type TimedFix,
} from "@/core/locationFix";

export {
  CAPTURE_FIX_TIMEOUT_MS,
  FRESH_FIX_MAX_AGE_MS,
  GETTING_LOCATION_MESSAGE,
  WARM_FIX_TIMEOUT_MS,
  isFreshFix,
  isUsableCoords,
  pickBestFix,
} from "@/core/locationFix";

function within<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  return Promise.race([
    promise,
    new Promise<null>((resolve) => setTimeout(() => resolve(null), ms)),
  ]);
}

export async function countryAt(coords: {
  latitude: number;
  longitude: number;
}): Promise<string | null> {
  if (Platform.OS === "web") return null;
  try {
    const places = await within(Location.reverseGeocodeAsync(coords), CAPTURE_FIX_TIMEOUT_MS);
    const hit = places?.find((place) => place.isoCountryCode);
    return normalizeCountryCode(hit?.isoCountryCode);
  } catch {
    return null;
  }
}

export type DeviceCoords = FixCoords;

type WarmState = {
  cache: TimedFix | null;
  /** Shared in-flight acquisition so mount warm-up and shutter share one fix. */
  inflight: Promise<TimedFix | null> | null;
  watch: Location.LocationSubscription | null;
};

const warm: WarmState = {
  cache: null,
  inflight: null,
  watch: null,
};

function timedFromPosition(position: Location.LocationObject | null): TimedFix | null {
  if (!position) return null;
  const coords = {
    latitude: position.coords.latitude,
    longitude: position.coords.longitude,
  };
  if (!isUsableCoords(coords)) return null;
  const atMs =
    typeof position.timestamp === "number" && Number.isFinite(position.timestamp)
      ? position.timestamp
      : Date.now();
  const accuracy = position.coords.accuracy;
  const accuracyM =
    typeof accuracy === "number" && Number.isFinite(accuracy) ? accuracy : null;
  return { coords, atMs, accuracyM };
}

function remember(fix: TimedFix | null): TimedFix | null {
  if (!fix) return null;
  if (!warm.cache || fix.atMs >= warm.cache.atMs) warm.cache = fix;
  return fix;
}

async function ensureForegroundPermission(options?: {
  /** When false (Map tab), skip rationale and never prompt — use country fallback. */
  educate?: boolean;
}): Promise<boolean> {
  const educate = options?.educate !== false;
  let permission = await Location.getForegroundPermissionsAsync();
  if (permission.granted) return true;

  const mayProceed = await ensurePhotoLocationRationaleIfNeeded(permission, educate);
  if (!mayProceed) return false;

  if (!permission.granted && permission.canAskAgain) {
    permission = await Location.requestForegroundPermissionsAsync();
  }
  return permission.granted;
}

async function readLastKnown(): Promise<TimedFix | null> {
  try {
    const last = await Location.getLastKnownPositionAsync({
      maxAge: STALE_FIX_MAX_AGE_MS,
    });
    return remember(timedFromPosition(last));
  } catch {
    return null;
  }
}

async function readCurrent(timeoutMs: number): Promise<TimedFix | null> {
  try {
    const position = await within(
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
      timeoutMs,
    );
    return remember(timedFromPosition(position));
  } catch {
    return null;
  }
}

/**
 * Acquire a fix: prefer fresh warm/last-known, otherwise wait for current.
 * Never fabricates coordinates.
 */
async function acquireFix(timeoutMs: number): Promise<TimedFix | null> {
  const nowMs = Date.now();
  if (warm.cache && isUsableCoords(warm.cache.coords)) {
    const ageOk =
      nowMs - warm.cache.atMs <= FRESH_FIX_MAX_AGE_MS && nowMs - warm.cache.atMs >= 0;
    if (ageOk) return warm.cache;
  }

  const lastKnown = await readLastKnown();
  const freshLast = pickBestFix({
    nowMs: Date.now(),
    warm: warm.cache,
    lastKnown,
    current: null,
    freshMaxAgeMs: FRESH_FIX_MAX_AGE_MS,
  });
  if (freshLast) return freshLast;

  // Start current fix; if warm-up is already in flight, race both.
  const currentPromise = readCurrent(timeoutMs);
  const shared = warm.inflight
    ? Promise.race([currentPromise, warm.inflight])
    : currentPromise;
  const current = await shared;

  return pickBestFix({
    nowMs: Date.now(),
    warm: warm.cache,
    lastKnown,
    current,
    freshMaxAgeMs: FRESH_FIX_MAX_AGE_MS,
    staleMaxAgeMs: STALE_FIX_MAX_AGE_MS,
  });
}

async function runWarmAcquisition(): Promise<TimedFix | null> {
  try {
    if (!(await ensureForegroundPermission())) return null;
    // Kick a watch so the provider stays warm until the first usable fix.
    if (!warm.watch) {
      try {
        warm.watch = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.Balanced,
            distanceInterval: 25,
            timeInterval: 1000,
          },
          (position) => {
            remember(timedFromPosition(position));
          },
        );
      } catch {
        // watch is best-effort; getCurrentPosition below still runs.
      }
    }
    return await acquireFix(WARM_FIX_TIMEOUT_MS);
  } catch {
    return null;
  }
}

/**
 * Start GPS acquisition as soon as Capture is on screen so the first shutter
 * tap is not racing a cold provider. Safe to call repeatedly.
 */
export function warmLocation(): void {
  if (Platform.OS === "web") return;
  if (warm.inflight) return;
  warm.inflight = runWarmAcquisition().finally(() => {
    warm.inflight = null;
  });
}

/** Best-effort coords from the warm cache (no permission prompt). */
export function peekWarmCoords(): DeviceCoords | null {
  if (Platform.OS === "web") return null;
  const fix = warm.cache;
  if (fix && isUsableCoords(fix.coords)) return fix.coords;
  return null;
}

/** Stop watchers when leaving Capture (cache kept for a quick return). */
export function stopLocationWarmup(): void {
  if (warm.watch) {
    try {
      warm.watch.remove();
    } catch {
      // ignore
    }
    warm.watch = null;
  }
}

/** Clears in-memory warm state between unit tests (no-op in production). */
export function resetLocationWarmStateForTests(): void {
  stopLocationWarmup();
  warm.cache = null;
  warm.inflight = null;
}

/**
 * Device lat/lng for Map opening and camera capture. Reuses warm cache /
 * last-known / current fix. Web, deny, and true timeout return null.
 */
async function coordsWithWarmCache(timeoutMs: number): Promise<DeviceCoords | null> {
  const nowMs = Date.now();
  if (warmFixReadyForShutter(warm.cache, nowMs)) {
    return warm.cache.coords;
  }

  // Join an in-flight warm-up instead of starting a competing cold request.
  if (warm.inflight) {
    const warmed = await within(warm.inflight, timeoutMs);
    if (warmed && isUsableCoords(warmed.coords)) return warmed.coords;
    if (warm.cache && isUsableCoords(warm.cache.coords)) {
      const age = Date.now() - warm.cache.atMs;
      if (age >= 0 && age <= STALE_FIX_MAX_AGE_MS) return warm.cache.coords;
    }
  }
  const fix = await acquireFix(timeoutMs);
  return fix?.coords ?? null;
}

export async function coordsHere(options?: {
  timeoutMs?: number;
  educate?: boolean;
}): Promise<DeviceCoords | null> {
  if (Platform.OS === "web") return null;
  try {
    if (!(await ensureForegroundPermission({ educate: options?.educate }))) return null;
    const timeoutMs = options?.timeoutMs ?? CAPTURE_FIX_TIMEOUT_MS;
    return await coordsWithWarmCache(timeoutMs);
  } catch {
    return null;
  }
}

export type CaptureLocationResolveResult =
  | { ok: true; countryCode: string }
  | { ok: false; kind: CaptureLocationFailureKind };

/**
 * Camera shutter path: request permission when needed, reject when denied or
 * location services are off, then wait for a real GPS fix.
 */
export async function resolveCountryForCameraCapture(options?: {
  timeoutMs?: number;
}): Promise<CaptureLocationResolveResult> {
  if (Platform.OS === "web") return { ok: false, kind: "no_fix" };
  try {
    let permission = await Location.getForegroundPermissionsAsync();
    if (!permission.granted) {
      const mayProceed = await ensurePhotoLocationRationaleIfNeeded(permission, true);
      if (!mayProceed) return { ok: false, kind: "permission_denied" };
      if (permission.canAskAgain !== false) {
        permission = await Location.requestForegroundPermissionsAsync();
      }
      if (!permission.granted) {
        return { ok: false, kind: "permission_denied" };
      }
    }

    let servicesOn = true;
    try {
      servicesOn = await Location.hasServicesEnabledAsync();
    } catch {
      servicesOn = true;
    }
    if (!servicesOn) return { ok: false, kind: "location_services_off" };

    const timeoutMs = options?.timeoutMs ?? CAPTURE_FIX_TIMEOUT_MS;
    const coords = await coordsWithWarmCache(timeoutMs);
    if (!coords) return { ok: false, kind: "no_fix" };
    const countryCode = await countryAt(coords);
    if (!countryCode) return { ok: false, kind: "no_fix" };
    return { ok: true, countryCode };
  } catch {
    return { ok: false, kind: "no_fix" };
  }
}

export async function foregroundLocationGranted(): Promise<boolean> {
  if (Platform.OS === "web") return false;
  try {
    const permission = await Location.getForegroundPermissionsAsync();
    return permission.granted;
  } catch {
    return false;
  }
}

export async function locationServicesEnabled(): Promise<boolean> {
  if (Platform.OS === "web") return false;
  try {
    return await Location.hasServicesEnabledAsync();
  } catch {
    return true;
  }
}

export async function openDeviceLocationSettings(): Promise<void> {
  if (Platform.OS === "android") {
    try {
      await Linking.sendIntent("android.settings.LOCATION_SOURCE_SETTINGS");
      return;
    } catch {
      // Fall through to app settings.
    }
  }
  await Linking.openSettings();
}

/**
 * The country the phone is in now, for a photo taken with the camera.
 * Asks for location permission the first time. A "no" (or no fix) returns
 * null — callers must refuse the upload (GPS required).
 */
export async function countryHere(options?: {
  timeoutMs?: number;
}): Promise<string | null> {
  const coords = await coordsHere(options);
  if (!coords) return null;
  return countryAt(coords);
}

/** A first guess for the country picker, from the phone's region setting. */
export function countryFromLocale(): string | null {
  try {
    const locale = Intl.DateTimeFormat().resolvedOptions().locale;
    const region = locale.match(/[-_]([A-Za-z]{2})\b/)?.[1];
    return normalizeCountryCode(region);
  } catch {
    return null;
  }
}
