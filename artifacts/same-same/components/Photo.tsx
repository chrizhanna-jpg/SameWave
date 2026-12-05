import { Image, type ImageSource as ExpoImageSource } from "expo-image";
import React, { useEffect, useMemo, useRef, useState } from "react";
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
  remainingHoldAfterLoadMs,
} from "@/core/photoBlurPreview";
import { PHOTO_HOLD_REVEAL_MS, shouldForceRevealHold } from "@/core/photoReveal";
import { useAppState } from "@/state/AppState";
import { colors } from "@/theme";

interface Props {
  /** A file, data or web address. Null when only the server has the photo. */
  uri: string | null;
  /** With no `uri`, the user's own photo is fetched from the server by this id. */
  ownPhotoId?: string;
  /** Static blur. Ignored while `blurIn` is driving the soft→sharp settle. */
  blurRadius?: number;
  /**
   * Wave-style load: keep the image at opacity 0 until it has loaded *with*
   * soft blur already applied, then reveal instantly (no fade). After a hold,
   * snap sharp with transition 0 — never paint a sharp first frame.
   */
  blurIn?: boolean;
  /**
   * Opt-in. Off by default. When set, start the soft-hold clock as the source
   * opens (parallel with the download) and, if a deck-preview URL can be
   * derived, paint that blurred copy immediately, then crossfade to HD.
   * Sharp at max(download, hold) — never the sum. No preview URL keeps
   * today's black hold, with the same overlapping clock when blurIn is on.
   * Enable only on Match, Wave load, and Ripples received.
   */
  blurPreview?: boolean;
  /**
   * Match / full-bleed: never show the "Unavailable" label. Loading and hard
   * failure both keep a quiet dark placeholder (blurred surface, no copy).
   */
  quiet?: boolean;
  /** Called when the image cannot be shown (broken local file / server 404). */
  onUnavailable?: () => void;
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
  ownPhotoId,
  blurRadius,
  blurIn = false,
  blurPreview = false,
  quiet = false,
  onUnavailable,
  style,
  accessibilityLabel,
}: Props) {
  const { backend } = useAppState();
  const holdMs = blurPreview ? PHOTO_BLUR_PREVIEW_HOLD_MS : PHOTO_BLUR_IN_MS;
  const [remote, setRemote] = useState<ExpoImageSource | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  const [useRemoteFallback, setUseRemoteFallback] = useState(false);
  const [blurElapsed, setBlurElapsed] = useState(blurIn ? -1 : holdMs);
  /** Hold opacity at 0 until onLoad fires with soft blur already set. */
  const [revealed, setRevealed] = useState(!blurIn);
  const [previewFailed, setPreviewFailed] = useState(false);
  const [previewDismissed, setPreviewDismissed] = useState(false);
  const sharpenTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const holdRevealTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** When this source opened — overlap clock for blurPreview only. */
  const openedAtRef = useRef(Date.now());
  const previewFade = useRef(new Animated.Value(0)).current;
  const previewFading = useRef(false);
  /** Prevents onLoad → blurRadius change → onLoad loops that flicker soft↔sharp. */
  const sharpenArmed = useRef(false);
  const unavailableNotified = useRef(false);

  useEffect(() => {
    openedAtRef.current = Date.now();
    setFailed(false);
    setAttempt(0);
    setUseRemoteFallback(false);
    setPreviewFailed(false);
    setPreviewDismissed(false);
    previewFading.current = false;
    previewFade.setValue(0);
    unavailableNotified.current = false;
    if (blurIn) {
      setBlurElapsed(-1);
      setRevealed(false);
      sharpenArmed.current = false;
      if (sharpenTimer.current) {
        clearTimeout(sharpenTimer.current);
        sharpenTimer.current = null;
      }
      if (holdRevealTimer.current) {
        clearTimeout(holdRevealTimer.current);
        holdRevealTimer.current = null;
      }
    } else {
      setRevealed(true);
    }
  }, [uri, ownPhotoId, blurIn, blurPreview, holdMs, previewFade]);

  // blurPreview: if the hold already elapsed while blurIn was off (Wave splash
  // static blur), snap sharp when blurIn turns on instead of adding another 1.5s.
  // Without this, a Pass/ceremony settle onto the longer hold can leave the
  // bottom photo stuck blurred after the first Pass (MSD-14).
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
  }, [blurPreview, blurIn, holdMs, uri, ownPhotoId]);

  useEffect(() => {
    return () => {
      if (sharpenTimer.current) clearTimeout(sharpenTimer.current);
      if (holdRevealTimer.current) clearTimeout(holdRevealTimer.current);
    };
  }, []);

  useEffect(() => {
    const wantRemote = Boolean(ownPhotoId) && (!uri || useRemoteFallback);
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
  }, [uri, ownPhotoId, backend, attempt, useRemoteFallback]);

  useEffect(() => {
    if (!failed || unavailableNotified.current) return;
    unavailableNotified.current = true;
    onUnavailable?.();
  }, [failed, onUnavailable]);

  const source: ExpoImageSource | null = useMemo(() => {
    if (uri && !useRemoteFallback) return { uri };
    return remote;
  }, [uri, useRemoteFallback, remote]);

  // Soft from the first painted frame when blurIn; static blurRadius otherwise.
  const effectiveBlur = blurIn
    ? blurInRadiusAt(blurElapsed, holdMs)
    : (blurRadius ?? 0);

  const beginSharpen = () => {
    if (!blurIn && !blurPreview) return;
    if (holdRevealTimer.current) {
      clearTimeout(holdRevealTimer.current);
      holdRevealTimer.current = null;
    }
    // Reveal only once the soft frame is ready — never show sharp first.
    if (blurIn) setRevealed(true);
    // Crossfade the HD frame over a deck-preview when opt-in is on.
    if (blurPreview && !previewFading.current && !previewFailed) {
      previewFading.current = true;
      Animated.timing(previewFade, {
        toValue: 1,
        duration: PHOTO_PREVIEW_CROSSFADE_MS,
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished) setPreviewDismissed(true);
      });
    }
    if (!blurIn) return;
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
    if (!blurIn || revealed || !source || failed) {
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
    // beginSharpen closes over latest blurIn/hold state; uri change resets revealed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blurIn, revealed, source, failed, uri, ownPhotoId]);

  const previewUrl = blurPreview
    ? deckPreviewUrlFromDisplay(uri, ownPhotoId)
    : null;
  const showPreviewLayer = Boolean(
    blurPreview && previewUrl && !previewFailed && !previewDismissed,
  );

  const markFailed = () => {
    // Local file gone → try the server once when we have an id.
    if (uri && !useRemoteFallback && ownPhotoId) {
      setUseRemoteFallback(true);
      setAttempt(0);
      setFailed(false);
      return;
    }
    // Server signed URL can expire; ask once more for a fresh link.
    if ((!uri || useRemoteFallback) && ownPhotoId && attempt === 0) {
      setAttempt(1);
      return;
    }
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
    <View style={[styles.box, quiet && styles.boxQuiet, style as StyleProp<object>]}>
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
            accessibilityElementsHidden
            importantForAccessibility="no"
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
            source={source}
            style={[
              StyleSheet.absoluteFill,
              // Hold invisible until soft blur is on the loaded bitmap.
              // blurPreview crossfades this HD frame over the deck-preview.
              {
                opacity: showPreviewLayer
                  ? 1
                  : blurIn && !revealed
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
            // No fade on reveal or on soft→sharp — preview→HD is the Animated opacity above.
            transition={0}
            cachePolicy="memory-disk"
            accessibilityLabel={accessibilityLabel}
            onLoad={beginSharpen}
            onLoadEnd={beginSharpen}
            onError={markFailed}
          />
        </Animated.View>
      ) : showLabel ? (
        <View style={styles.missing} accessibilityLabel="Photo unavailable">
          <Txt variant="quiet" tone="secondary" center>
            Unavailable
          </Txt>
        </View>
      ) : showPreviewLayer ? null : (
        // Loading remote, or quiet failure — dark placeholder only.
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
  boxQuiet: { backgroundColor: "#000000" },
  missing: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 6,
    backgroundColor: colors.surface,
  },
  placeholder: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "#000000",
  },
});
