import { Image, type ImageSource as ExpoImageSource } from "expo-image";
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  Platform,
  StyleSheet,
  View,
  type ImageStyle,
  type StyleProp,
} from "react-native";

import { Txt } from "@/components/Txt";
import { PHOTO_BLUR_IN_MS, PHOTO_BLUR_IN_RADIUS, blurInRadiusAt } from "@/core/photoBlurIn";
import {
  PHOTO_BLUR_PREVIEW_HOLD_MS,
  PHOTO_PREVIEW_CROSSFADE_MS,
  deckPreviewUrlFromDisplay,
  isDeckPreviewUri,
  remainingHoldAfterLoadMs,
} from "@/core/photoBlurPreview";
import { PHOTO_HOLD_REVEAL_MS, shouldForceRevealHold } from "@/core/photoReveal";
import { startAnimatedWithSettle } from "@/core/animationSettle";
import { cachedPhotoSource } from "@/core/cachedPhotoSource";
import { useMotionPreference } from "@/device/motion";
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
   * Opt-in. Off by default. When set, start the soft-hold clock as the source
   * opens (parallel with the download) and, if a deck-preview URL can be
   * derived, paint that blurred copy immediately, then crossfade to HD.
   * Sharp at max(download, hold) — never the sum. No preview URL keeps
   * today's black hold, with the same overlapping clock.
   * On for Match Pass incoming so deck-preview covers the HD load gap.
   */
  blurPreview?: boolean;
  /** Candidates API inlined `data:` preview — shown before network deck-preview. */
  inlinePreviewUri?: string | null;
  /** Override preview→HD crossfade (Match uses MATCH_PREVIEW_CROSSFADE_MS). */
  previewCrossfadeMs?: number;
  /**
   * Match / full-bleed: never show the "Unavailable" label. Loading and hard
   * failure both keep a quiet soft placeholder (no copy).
   */
  quiet?: boolean;
  /**
   * Placeholder / box fill while loading. Match uses `dark` so holdUntilLoad
   * does not flash pale-moss "white" over the black Match chrome (Chris 30 Nov).
   * Default `light` keeps Waves / Account tiles on the forest surface.
   */
  canvas?: "light" | "dark";
  /**
   * Hold opacity 0 until onLoad for this exact source (neutral placeholder only).
   * Used for Ripples-received tops so a previous bitmap cannot flash.
   */
  holdUntilLoad?: boolean;
  /** expo-image load priority — inbox tops use high so they keep up with bottom. */
  priority?: "low" | "normal" | "high";
  /** Called when the image cannot be shown (broken local file / server 404). */
  onUnavailable?: () => void;
  /** Soft blur frame is on-screen (blurIn reveal) — Match Pass morph starts here. */
  onSoftReady?: () => void;
  /** Blur-in finished or non-blur image is sharp on-screen — Match actions reveal here. */
  onBlurClear?: () => void;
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
  blurInHoldMs,
  blurPreview = false,
  inlinePreviewUri = null,
  previewCrossfadeMs,
  quiet = false,
  canvas = "light",
  holdUntilLoad = false,
  priority = "normal",
  onUnavailable,
  onSoftReady,
  onBlurClear,
  style,
  accessibilityLabel,
}: Props) {
  const { backend } = useAppState();
  const canvasFill = canvas === "dark" ? colors.matchCanvas : colors.surface;
  const placeholderFill =
    canvas === "dark" ? colors.matchCanvas : colors.surfaceTranslucent;
  /**
   * Identity includes the live uri so a source change remounts expo-image and
   * clears any prior bitmap. Callers that must not flash a foreign capture must
   * not pass that capture as `uri` (see resolveInboxTopPhoto) — pinning file://
   * was abandoned for Ripples-received (Chris 30 Nov).
   */
  const baseIdentity =
    recyclingKey ||
    ownPhotoId ||
    (typeof localSource === "number" ? `asset:${localSource}` : null) ||
    (localSource && typeof localSource === "object" && "uri" in localSource
      ? String((localSource as { uri?: string }).uri ?? "local")
      : null) ||
    "photo";
  const sourceIdentity =
    typeof uri === "string" && uri.length > 0 ? `${baseIdentity}|${uri}` : baseIdentity;
  const displayUri = uri;
  const crossfadeMs = previewCrossfadeMs ?? PHOTO_PREVIEW_CROSSFADE_MS;
  const holdMs = Math.max(
    0,
    blurInHoldMs ??
      (blurPreview ? PHOTO_BLUR_PREVIEW_HOLD_MS : PHOTO_BLUR_IN_MS),
  );

  const [remote, setRemote] = useState<ExpoImageSource | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  const [useRemoteFallback, setUseRemoteFallback] = useState(false);
  const [blurElapsed, setBlurElapsed] = useState(blurIn ? -1 : holdMs);
  /** Hold opacity at 0 until onLoad (blurIn and/or holdUntilLoad). */
  const [revealed, setRevealed] = useState(!(blurIn || holdUntilLoad));
  const [previewFailed, setPreviewFailed] = useState(false);
  const [previewDismissed, setPreviewDismissed] = useState(false);
  const sharpenTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** When this source opened — overlap clock for blurPreview only. */
  const openedAtRef = useRef(Date.now());
  const previewFade = useRef(new Animated.Value(0)).current;
  const previewFading = useRef(false);
  const holdRevealTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Prevents onLoad → blurRadius change → onLoad loops that flicker soft↔sharp. */
  const sharpenArmed = useRef(false);
  const unavailableNotified = useRef(false);
  const softReadyNotified = useRef(false);
  const blurClearNotified = useRef(false);
  const onSoftReadyRef = useRef(onSoftReady);
  onSoftReadyRef.current = onSoftReady;
  const onBlurClearRef = useRef(onBlurClear);
  onBlurClearRef.current = onBlurClear;
  const holding = blurIn || holdUntilLoad;
  const motionPref = useMotionPreference();
  // Reset reveal in the same render as a source identity change so expo-image
  // cannot paint the previous bitmap for one frame at opacity 1.
  const identityRef = useRef(sourceIdentity);
  if (identityRef.current !== sourceIdentity) {
    identityRef.current = sourceIdentity;
    openedAtRef.current = Date.now();
    if (holding) {
      if (revealed) setRevealed(false);
      if (blurIn && blurElapsed !== -1) setBlurElapsed(-1);
    }
  }

  useEffect(() => {
    setFailed(false);
    setAttempt(0);
    setUseRemoteFallback(false);
    setPreviewFailed(false);
    setPreviewDismissed(false);
    previewFading.current = false;
    previewFade.setValue(0);
    unavailableNotified.current = false;
    softReadyNotified.current = false;
    blurClearNotified.current = false;
    sharpenArmed.current = false;
    if (sharpenTimer.current) {
      clearTimeout(sharpenTimer.current);
      sharpenTimer.current = null;
    }
    if (holdRevealTimer.current) {
      clearTimeout(holdRevealTimer.current);
      holdRevealTimer.current = null;
    }
    if (holding) {
      setBlurElapsed(blurIn ? -1 : holdMs);
      setRevealed(false);
    } else {
      setRevealed(true);
    }
  }, [displayUri, localSource, ownPhotoId, recyclingKey, sourceIdentity, blurIn, holdUntilLoad, holdMs, holding, blurPreview]);

  // Reduce-motion: skip the soft hold — snap sharp once Accessibility answers.
  useEffect(() => {
    if (!blurIn || !motionPref.ready || !motionPref.reduced) return;
    setRevealed(true);
    setBlurElapsed(holdMs);
    sharpenArmed.current = true;
  }, [blurIn, motionPref.ready, motionPref.reduced, holdMs]);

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

  // blurPreview: if the hold already elapsed while blurIn was off (Wave splash
  // static blur), snap sharp when blurIn turns on instead of adding another 1.5s.
  useEffect(() => {
    if (!blurPreview || !blurIn) return;
    const remain = remainingHoldAfterLoadMs({
      elapsedSinceOpenMs: Date.now() - openedAtRef.current,
      holdMs,
    });
    if (remain !== 0) return;
    setRevealed(true);
    setBlurElapsed(holdMs);
    sharpenArmed.current = true;
    if (!softReadyNotified.current) {
      softReadyNotified.current = true;
      onSoftReadyRef.current?.();
    }
  }, [blurPreview, blurIn, holdMs, sourceIdentity]);

  useEffect(() => {
    return () => {
      if (sharpenTimer.current) clearTimeout(sharpenTimer.current);
      if (holdRevealTimer.current) clearTimeout(holdRevealTimer.current);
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
    cachedPhotoSource(backend, ownPhotoId)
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
    if (!holding) return;
    if (holdRevealTimer.current) {
      clearTimeout(holdRevealTimer.current);
      holdRevealTimer.current = null;
    }
    // Reveal only once the soft frame is ready — never show sharp first.
    setRevealed(true);
    // Crossfade the HD frame over a deck-preview, including the safety timeout
    // path where onLoad never arrives.
    if (blurPreview && !previewFading.current && !previewFailed) {
      const hasPreview = Boolean(
        (inlinePreviewUri && /^data:/i.test(inlinePreviewUri.trim())) ||
          deckPreviewUrlFromDisplay(displayUri, ownPhotoId),
      );
      // No preview bitmap — drop the layer immediately so it cannot stick.
      if (!hasPreview) {
        setPreviewDismissed(true);
      } else {
        previewFading.current = true;
        // Android can end the crossfade with finished:false; still dismiss.
        startAnimatedWithSettle(
          Animated.timing(previewFade, {
            toValue: 1,
            duration: crossfadeMs,
            useNativeDriver: true,
          }),
          () => setPreviewDismissed(true),
        );
      }
    }
    if (!blurIn) return;
    notifySoftReady();
    // expo-image often re-fires onLoad when blurRadius changes; arm once per source.
    if (sharpenArmed.current) return;
    sharpenArmed.current = true;
    if (sharpenTimer.current) clearTimeout(sharpenTimer.current);
    // Overlap: the hold started when the source opened, not when bytes arrived.
    const remain = blurPreview
      ? remainingHoldAfterLoadMs({
          elapsedSinceOpenMs: Date.now() - openedAtRef.current,
          holdMs,
        })
      : holdMs;
    if (remain === 0) {
      setBlurElapsed(holdMs);
      return;
    }
    setBlurElapsed(0);
    sharpenTimer.current = setTimeout(() => {
      setBlurElapsed(holdMs);
      sharpenTimer.current = null;
    }, remain);
  };

  // Safety: if onLoad never fires (cache / MaskedView), force-reveal after timeout.
  useEffect(() => {
    if (!holding || revealed || !source || failed) {
      if (holdRevealTimer.current) {
        clearTimeout(holdRevealTimer.current);
        holdRevealTimer.current = null;
      }
      return;
    }
    if (holdRevealTimer.current) clearTimeout(holdRevealTimer.current);
    const started = Date.now();
    holdRevealTimer.current = setTimeout(() => {
      holdRevealTimer.current = null;
      if (
        shouldForceRevealHold({
          holding: true,
          revealed: false,
          elapsedMs: Date.now() - started,
          timeoutMs: PHOTO_HOLD_REVEAL_MS,
        })
      ) {
        beginSharpen();
      }
    }, PHOTO_HOLD_REVEAL_MS);
    return () => {
      if (holdRevealTimer.current) {
        clearTimeout(holdRevealTimer.current);
        holdRevealTimer.current = null;
      }
    };
    // beginSharpen closes over latest blurIn/hold state; identity change resets revealed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [holding, revealed, source, failed, sourceIdentity]);

  const inlinePreview =
    inlinePreviewUri && /^data:/i.test(inlinePreviewUri.trim())
      ? inlinePreviewUri.trim()
      : null;
  const previewUrl = blurPreview
    ? (inlinePreview ?? deckPreviewUrlFromDisplay(displayUri, ownPhotoId))
    : null;
  const showPreviewLayer = Boolean(
    blurPreview && previewUrl && !previewFailed && !previewDismissed,
  );

  const notifySoftReady = useCallback(() => {
    if (!blurIn || softReadyNotified.current) return;
    softReadyNotified.current = true;
    onSoftReadyRef.current?.();
  }, [blurIn]);

  const notifyBlurClear = useCallback(() => {
    if (blurClearNotified.current) return;
    blurClearNotified.current = true;
    onBlurClearRef.current?.();
  }, []);

  // Match actions: reveal with the sharp photo, not while the blurred
  // deck-preview is still covering it. useLayoutEffect so the buttons commit
  // in the same frame the blur disappears — no trailing fade.
  useLayoutEffect(() => {
    if (blurIn) {
      if (blurElapsed < holdMs) return;
      // Preview stays blurred until its crossfade finishes and the layer drops.
      if (showPreviewLayer) return;
      notifyBlurClear();
      return;
    }
    if (!revealed || failed || !source) return;
    notifyBlurClear();
  }, [
    blurIn,
    blurElapsed,
    holdMs,
    revealed,
    failed,
    source,
    notifyBlurClear,
    sourceIdentity,
    showPreviewLayer,
  ]);

  const onPreviewLoaded = useCallback(() => {
    if (!blurPreview) return;
    // Match blur-to-clear: overlap timer starts when blur pixels paint, not at mount.
    if (blurIn) openedAtRef.current = Date.now();
    if (!blurIn) return;
    notifySoftReady();
  }, [blurIn, blurPreview, notifySoftReady]);

  const markFailed = () => {
    // Public deck-preview only — do not escalate to authed `/image` (Pass hold).
    if (displayUri && isDeckPreviewUri(displayUri)) {
      setFailed(true);
      setRevealed(true);
      return;
    }
    // Local / uri gone → try the server once when we have an id.
    if (displayUri && !useRemoteFallback && ownPhotoId) {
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
    // Final failure: still clear the hold so Match never stays black forever.
    setFailed(true);
    setRevealed(true);
  };

  // Waiting on remote fetch is not a failure — never flash "Unavailable".
  const waitingForRemote = Boolean(ownPhotoId) && !source && !failed;
  const showImage = Boolean(source) && !failed;
  const showLabel = failed && !quiet && !waitingForRemote;
  const previewOpacity = previewFade.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 0],
  });

  return (
    <View
      style={[
        styles.box,
        { backgroundColor: canvasFill },
        style as StyleProp<object>,
      ]}
    >
      {showPreviewLayer && previewUrl ? (
        <Animated.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { opacity: previewOpacity }]}
        >
          <Image
            source={{ uri: previewUrl }}
            style={[
              StyleSheet.absoluteFill,
              Platform.OS === "web"
                ? ({ filter: `blur(${Math.min(PHOTO_BLUR_IN_RADIUS, 24)}px)` } as ImageStyle)
                : null,
            ]}
            contentFit="cover"
            blurRadius={Platform.OS === "web" ? 0 : PHOTO_BLUR_IN_RADIUS}
            transition={0}
            cachePolicy="memory-disk"
            priority={priority}
            accessibilityElementsHidden
            importantForAccessibility="no"
            onLoad={onPreviewLoaded}
            onLoadEnd={onPreviewLoaded}
            onError={() => setPreviewFailed(true)}
          />
        </Animated.View>
      ) : null}
      {showImage ? (
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            showPreviewLayer ? { opacity: previewFade } : null,
          ]}
        >
        <Image
          // Remount on identity change (web has no recyclingKey clear).
          key={sourceIdentity}
          source={source}
          style={[
            StyleSheet.absoluteFill,
            // Hold invisible until soft blur / holdUntilLoad onLoad.
            // blurPreview crossfades this HD frame over the deck-preview.
            {
              opacity: showPreviewLayer
                ? 1
                : (blurIn || holdUntilLoad) && !revealed
                  ? 0
                  : 1,
            },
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
          // The preview→HD crossfade is the Animated opacity above, not this prop.
          transition={0}
          cachePolicy="memory-disk"
          priority={priority}
          // Native: clear previous bitmap when this identity changes (Match Pass /
          // Wave ceremony / list tiles) so the last photo cannot flash.
          recyclingKey={sourceIdentity}
          accessibilityLabel={accessibilityLabel}
          onLoad={beginSharpen}
          onLoadEnd={beginSharpen}
          onError={markFailed}
        />
        </Animated.View>
      ) : showLabel ? (
        <View
          style={[styles.missing, { backgroundColor: canvasFill }]}
          accessibilityLabel="Photo unavailable"
        >
          <Txt variant="quiet" tone="secondary" center>
            Unavailable
          </Txt>
        </View>
      ) : showPreviewLayer ? null : (
        // Loading / holdUntilLoad — sized fill matching canvas (never pale flash on Match).
        <View
          style={[styles.placeholder, { backgroundColor: placeholderFill }]}
          accessibilityLabel={failed ? "Photo unavailable" : undefined}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { overflow: "hidden" },
  missing: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 6,
  },
  placeholder: {
    ...StyleSheet.absoluteFill,
  },
});
