import { Image, type ImageSource as ExpoImageSource } from "expo-image";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Platform, StyleSheet, View, type ImageStyle, type StyleProp } from "react-native";

import { Txt } from "@/components/Txt";
import { PHOTO_BLUR_IN_MS, PHOTO_BLUR_IN_RADIUS, blurInRadiusAt } from "@/core/photoBlurIn";
import { useAppState } from "@/state/AppState";
import { colors } from "@/theme";

interface Props {
  /** A file, data or web address. Null when only the server has the photo. */
  uri: string | null;
  /**
   * On-device / bundled Image source (require() number or { uri }). Used first
   * so Match / Waves never flash a black quiet placeholder while waiting on
   * the network for a photo that is already local.
   */
  localSource?: ExpoImageSource | number | null;
  /** With no `uri`, the user's own photo is fetched from the server by this id. */
  ownPhotoId?: string;
  /**
   * Identity for expo-image recycling. When this changes, the native view
   * clears before loading so a previous bitmap cannot flash. Defaults to
   * ownPhotoId, then uri.
   */
  recyclingKey?: string | null;
  /** Static blur. Ignored while `blurIn` is driving the soft→sharp settle. */
  blurRadius?: number;
  /**
   * Wave-style load: keep the image at opacity 0 until it has loaded *with*
   * soft blur already applied, then reveal instantly (no fade). After a hold,
   * snap sharp with transition 0 — never paint a sharp first frame.
   */
  blurIn?: boolean;
  /** Override soft-hold duration before snap-sharp (defaults to PHOTO_BLUR_IN_MS). */
  blurInHoldMs?: number;
  /**
   * Match / full-bleed: never show the "Unavailable" label. Loading and hard
   * failure both keep a quiet soft placeholder (blurred surface, no copy).
   */
  quiet?: boolean;
  /** Called when the image cannot be shown (broken local file / server 404). */
  onUnavailable?: () => void;
  /** Soft blur frame is on-screen (blurIn reveal) — Match Pass morph starts here. */
  onSoftReady?: () => void;
  style?: StyleProp<ImageStyle>;
  accessibilityLabel?: string;
}

/**
 * One way to show a photo. It always fills its box.
 * Loading a remote `ownPhotoId` is not an error — only a real failure shows
 * the quiet "Unavailable" label (unless `quiet` suppresses it).
 */
export function Photo({
  uri,
  localSource = null,
  ownPhotoId,
  recyclingKey = null,
  blurRadius,
  blurIn = false,
  blurInHoldMs = PHOTO_BLUR_IN_MS,
  quiet = false,
  onUnavailable,
  onSoftReady,
  style,
  accessibilityLabel,
}: Props) {
  const { backend } = useAppState();
  /**
   * Stable slot identity = photo id / recycling key only — never the live uri.
   * Folding uri into the key remounted expo-image on every file://→https flip
   * (Chris: top photo pop-in after first paint). Cross-photo recycling is still
   * blocked because Match / Wave keys include the photoId.
   */
  const sourceIdentity =
    recyclingKey ||
    ownPhotoId ||
    (typeof localSource === "number" ? `asset:${localSource}` : null) ||
    (localSource && typeof localSource === "object" && "uri" in localSource
      ? String((localSource as { uri?: string }).uri ?? "local")
      : null) ||
    (typeof uri === "string" && uri.length > 0 ? uri : "photo");
  /**
   * Pin the first on-device file for this slot. Prefer it over a later network
   * uri so the painted bitmap never swaps under a stable identity.
   */
  const pinnedFileRef = useRef<{ slot: string; uri: string } | null>(null);
  if (pinnedFileRef.current && pinnedFileRef.current.slot !== sourceIdentity) {
    pinnedFileRef.current = null;
  }
  if (typeof uri === "string" && /^(file|content):/i.test(uri)) {
    if (!pinnedFileRef.current || pinnedFileRef.current.slot !== sourceIdentity) {
      pinnedFileRef.current = { slot: sourceIdentity, uri };
    }
  }
  const displayUri =
    pinnedFileRef.current?.slot === sourceIdentity ? pinnedFileRef.current.uri : uri;

  const [remote, setRemote] = useState<ExpoImageSource | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  const [useRemoteFallback, setUseRemoteFallback] = useState(false);
  const [blurElapsed, setBlurElapsed] = useState(blurIn ? -1 : blurInHoldMs);
  /** Hold opacity at 0 until onLoad fires with soft blur already set. */
  const [revealed, setRevealed] = useState(!blurIn);
  const sharpenTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Prevents onLoad → blurRadius change → onLoad loops that flicker soft↔sharp. */
  const sharpenArmed = useRef(false);
  const unavailableNotified = useRef(false);
  const softReadyNotified = useRef(false);
  const onSoftReadyRef = useRef(onSoftReady);
  onSoftReadyRef.current = onSoftReady;
  const holdMs = Math.max(0, blurInHoldMs);
  // Reset reveal in the same render as a source identity change so expo-image
  // cannot paint the previous bitmap for one frame at opacity 1.
  const identityRef = useRef(sourceIdentity);
  if (identityRef.current !== sourceIdentity) {
    identityRef.current = sourceIdentity;
    if (blurIn) {
      if (revealed) setRevealed(false);
      if (blurElapsed !== -1) setBlurElapsed(-1);
    }
  }

  useEffect(() => {
    setFailed(false);
    setAttempt(0);
    setUseRemoteFallback(false);
    unavailableNotified.current = false;
    softReadyNotified.current = false;
    sharpenArmed.current = false;
    if (sharpenTimer.current) {
      clearTimeout(sharpenTimer.current);
      sharpenTimer.current = null;
    }
    if (blurIn) {
      setBlurElapsed(-1);
      setRevealed(false);
    } else {
      setRevealed(true);
    }
  }, [displayUri, localSource, ownPhotoId, recyclingKey, sourceIdentity, blurIn]);

  // Match Pass soft-reveals with a short holdMs, then settles the same uri onto
  // the default PHOTO_BLUR_IN_MS. Without this, blurElapsed stays at the short
  // hold while the longer holdMs makes blurInRadiusAt treat the frame as still
  // soft — bottom photo stuck blurred after the first Pass.
  useEffect(() => {
    if (!blurIn || !sharpenArmed.current) return;
    if (sharpenTimer.current) {
      clearTimeout(sharpenTimer.current);
      sharpenTimer.current = null;
    }
    setBlurElapsed(holdMs);
  }, [blurIn, holdMs]);

  useEffect(() => {
    return () => {
      if (sharpenTimer.current) clearTimeout(sharpenTimer.current);
    };
  }, []);

  useEffect(() => {
    // Prefer on-device / bundled — never block Match top on a network round-trip.
    if (localSource != null || (displayUri && !useRemoteFallback)) {
      setRemote(null);
      return;
    }
    const wantRemote = Boolean(ownPhotoId) && (!displayUri || useRemoteFallback);
    if (!wantRemote || !ownPhotoId) {
      setRemote(null);
      return;
    }
    let cancelled = false;
    backend
      .photoSource(ownPhotoId)
      .then((source) => {
        if (!cancelled) setRemote({ uri: source.uri, headers: source.headers });
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [displayUri, localSource, ownPhotoId, backend, attempt, useRemoteFallback]);

  useEffect(() => {
    if (!failed || unavailableNotified.current) return;
    unavailableNotified.current = true;
    onUnavailable?.();
  }, [failed, onUnavailable]);

  const source: ExpoImageSource | number | null = useMemo(() => {
    if (localSource != null) return localSource;
    if (displayUri && !useRemoteFallback) return { uri: displayUri };
    return remote;
  }, [localSource, displayUri, useRemoteFallback, remote]);

  // Soft from the first painted frame when blurIn; static blurRadius otherwise.
  const effectiveBlur = blurIn
    ? blurInRadiusAt(blurElapsed, holdMs)
    : (blurRadius ?? 0);

  const beginSharpen = () => {
    if (!blurIn) return;
    // Reveal only once the soft frame is ready — never show sharp first.
    setRevealed(true);
    if (!softReadyNotified.current) {
      softReadyNotified.current = true;
      onSoftReadyRef.current?.();
    }
    // expo-image often re-fires onLoad when blurRadius changes; arm once per source.
    if (sharpenArmed.current) return;
    sharpenArmed.current = true;
    if (sharpenTimer.current) clearTimeout(sharpenTimer.current);
    setBlurElapsed(0);
    sharpenTimer.current = setTimeout(() => {
      setBlurElapsed(holdMs);
      sharpenTimer.current = null;
    }, holdMs);
  };

  const markFailed = () => {
    // Pinned local file gone → clear the pin and try the live / remote uri once.
    if (displayUri && !useRemoteFallback && ownPhotoId) {
      if (pinnedFileRef.current?.slot === sourceIdentity) {
        pinnedFileRef.current = null;
      }
      setUseRemoteFallback(true);
      setAttempt(0);
      setFailed(false);
      return;
    }
    // Server signed URL can expire; ask once more for a fresh link.
    if ((!displayUri || useRemoteFallback) && ownPhotoId && attempt === 0) {
      setAttempt(1);
      return;
    }
    setFailed(true);
  };

  // Waiting on remote fetch is not a failure — never flash "Unavailable".
  const waitingForRemote = Boolean(ownPhotoId) && !source && !failed;
  const showImage = Boolean(source) && !failed;
  const showLabel = failed && !quiet && !waitingForRemote;

  return (
    <View style={[styles.box, quiet && styles.boxQuiet, style as StyleProp<object>]}>
      {showImage ? (
        <Image
          // Remount on identity change (web has no recyclingKey clear).
          key={sourceIdentity}
          source={source}
          style={[
            StyleSheet.absoluteFill,
            // Hold invisible until soft blur is on the loaded bitmap.
            { opacity: blurIn && !revealed ? 0 : 1 },
            // expo-image blurRadius is a no-op on web; CSS filter keeps soft→sharp visible in previews.
            Platform.OS === "web" && effectiveBlur > 0
              ? ({ filter: `blur(${Math.min(effectiveBlur, 24)}px)` } as ImageStyle)
              : null,
          ]}
          contentFit="cover"
          blurRadius={
            Platform.OS === "web"
              ? 0
              : // Apply soft radius before first paint when blurIn (elapsed -1 → radius).
                Math.max(effectiveBlur, blurIn && !revealed ? PHOTO_BLUR_IN_RADIUS : 0)
          }
          // No fade on reveal or on soft→sharp — Chris wants snap, not soft↔sharp flicker.
          transition={0}
          cachePolicy="memory-disk"
          // Native: clear previous bitmap when this identity changes (Match Pass /
          // Wave ceremony / list tiles) so the last photo cannot flash.
          recyclingKey={sourceIdentity}
          accessibilityLabel={accessibilityLabel}
          onLoad={beginSharpen}
          onError={markFailed}
        />
      ) : showLabel ? (
        <View style={styles.missing} accessibilityLabel="Photo unavailable">
          <Txt variant="quiet" tone="secondary" center>
            Unavailable
          </Txt>
        </View>
      ) : (
        // Loading remote, or quiet failure — soft placeholder only (never black).
        <View
          style={styles.placeholder}
          accessibilityLabel={failed ? "Photo unavailable" : undefined}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { overflow: "hidden", backgroundColor: colors.surface },
  boxQuiet: { backgroundColor: colors.surface },
  missing: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 6,
    backgroundColor: colors.surface,
  },
  placeholder: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.surfaceTranslucent,
  },
});
