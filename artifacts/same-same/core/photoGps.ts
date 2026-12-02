/**
 * Parse and sanitise photo GPS from EXIF / MediaLibrary location payloads.
 * Android scoped storage often returns a GPS IFD with every field zeroed when
 * ACCESS_MEDIA_LOCATION is missing — treat that as redacted, never as 0,0.
 */

type Exif = Record<string, unknown>;

export type PhotoCoords = { latitude: number; longitude: number };

function field(exif: Exif, ...names: string[]): unknown {
  for (const name of names) {
    const value = exif[name];
    if (value !== null && value !== undefined && value !== "") return value;
  }
  return undefined;
}

function degrees(value: unknown, ref: unknown): number | null {
  let decimal: number | null = null;
  if (typeof value === "number") decimal = value;
  else if (typeof value === "string" && value.trim() !== "") decimal = Number(value);
  else if (Array.isArray(value) && value.length >= 3) {
    const [deg, min, sec] = value.map(Number) as [number, number, number];
    decimal = deg + min / 60 + sec / 3600;
  }
  if (decimal === null || !Number.isFinite(decimal)) return null;
  const direction = String(ref ?? "").trim().toUpperCase();
  if (direction === "S" || direction === "W") return -Math.abs(decimal);
  if (direction === "N" || direction === "E") return Math.abs(decimal);
  return decimal;
}

/**
 * Reject missing, NaN, out-of-range, and all-zero (Android redaction) coordinates.
 * Never accept 0,0 as a real capture location.
 */
export function sanitizeGpsCoords(
  coords: { latitude?: unknown; longitude?: unknown } | null | undefined,
): PhotoCoords | null {
  if (!coords) return null;
  const latitude = typeof coords.latitude === "number" ? coords.latitude : Number(coords.latitude);
  const longitude =
    typeof coords.longitude === "number" ? coords.longitude : Number(coords.longitude);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  // Android redacts GPS by writing zeros into the IFD when media-location is denied.
  if (latitude === 0 && longitude === 0) return null;
  return { latitude, longitude };
}

/** True when EXIF carries a GPS block that is all zeros / unusable (redacted). */
export function isRedactedGpsExif(exif: Exif | null | undefined): boolean {
  if (!exif) return false;
  const block = field(exif, "GPS", "{GPS}");
  const gps = block && typeof block === "object" ? (block as Exif) : exif;
  const hasGpsKeys =
    field(gps, "Latitude", "GPSLatitude", "latitude", "GPSLatitudeRef", "LatitudeRef") !==
      undefined ||
    field(gps, "Longitude", "GPSLongitude", "longitude", "GPSLongitudeRef", "LongitudeRef") !==
      undefined;
  if (!hasGpsKeys) return false;
  return coordsFromExif(exif) === null;
}

export function coordsFromExif(exif: Exif | null | undefined): PhotoCoords | null {
  if (!exif) return null;
  const block = field(exif, "GPS", "{GPS}");
  const gps = block && typeof block === "object" ? (block as Exif) : exif;
  const latitude = degrees(
    field(gps, "Latitude", "GPSLatitude", "latitude"),
    field(gps, "LatitudeRef", "GPSLatitudeRef"),
  );
  const longitude = degrees(
    field(gps, "Longitude", "GPSLongitude", "longitude"),
    field(gps, "LongitudeRef", "GPSLongitudeRef"),
  );
  return sanitizeGpsCoords(
    latitude === null || longitude === null ? null : { latitude, longitude },
  );
}

/** EXIF dates look like "2026:10:30 08:10:00", in the camera's local time. */
export function takenAtFromExif(exif: Exif | null | undefined): string | null {
  if (!exif) return null;
  const raw = field(exif, "DateTimeOriginal", "DateTimeDigitized", "DateTime");
  if (typeof raw !== "string") return null;
  const match = raw.match(/^(\d{4})[:-](\d{2})[:-](\d{2})[ T](\d{2}):(\d{2}):(\d{2})/);
  if (!match) return null;
  const [, y, mo, d, h, mi, s] = match;
  const offset = field(exif, "OffsetTimeOriginal", "OffsetTime");
  const zone = typeof offset === "string" && /^[+-]\d{2}:\d{2}$/.test(offset) ? offset : "";
  const date = new Date(`${y}-${mo}-${d}T${h}:${mi}:${s}${zone}`);
  const ms = date.getTime();
  // A photo cannot have been taken in the future; a wrong camera clock is treated as unknown.
  if (!Number.isFinite(ms) || ms > Date.now() + 24 * 60 * 60 * 1000) return null;
  return date.toISOString();
}
