import { LinearGradient } from "expo-linear-gradient";
import { useLocalSearchParams } from "expo-router";
import React, { useEffect, useMemo, useState } from "react";
import {
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { SoftIconDisc } from "@/components/Frost";
import { Icon } from "@/components/Icon";
import { PhotoMetaChip } from "@/components/PhotoMetaChip";
import { MATCH_RIPPLE_INK, RippleMark } from "@/components/RippleMark";
import { WaveJoin } from "@/components/WaveJoin";
import { WaveMark } from "@/components/WaveMark";
import {
  MATCH_PASS_MORPH_MS,
  MATCH_PASS_SHARPEN_MS,
} from "@/core/matchPassTransition";
import { PHOTO_BLUR_IN_MS, PHOTO_BLUR_IN_RADIUS } from "@/core/photoBlurIn";
import { waveLayoutMetrics } from "@/device/waveLayoutMetrics";
import { colors, layout, space } from "@/theme";

const ACTION_SIZE = 64;
const CLOSE_SIZE = layout.iconButtonSize;

/**
 * Preview-only: Match full-bleed mid-load (blur, no spinner/copy) vs sharp + soft discs.
 * `/match-blur-shot?phase=mid` | `phase=done` | `phase=fade` (fade kept as mid alias)
 * | `phase=after-pass` (short soft hold → settle onto PHOTO_BLUR_IN_MS; must stay sharp).
 */
export function MatchBlurShotInner() {
  const windowDims = useWindowDimensions();
  const metrics = useMemo(
    () => waveLayoutMetrics(),
    [windowDims.width, windowDims.height],
  );
  const [bleedSize, setBleedSize] = useState(metrics);
  useEffect(() => {
    setBleedSize(metrics);
  }, [metrics]);
  const { width, height } = bleedSize;
  const insets = useSafeAreaInsets();
  const { phase: raw, stage: rawStage } = useLocalSearchParams<{
    phase?: string;
    stage?: string;
  }>();
  // "fade" kept as a URL alias of mid — Chris removed the entrance fade.
  const phase =
    raw === "done" ? "done" : raw === "after-pass" ? "after-pass" : "mid";
  /** `stage=wave` mirrors Ripples-received match-back (Offer a Wave / Pass). */
  const offerWave = rawStage === "wave";
  // Reproduce Match Pass settle: soft-ready at MATCH_PASS_SHARPEN_MS, then
  // lengthen holdMs to PHOTO_BLUR_IN_MS on the same uri (must not re-blur).
  const [passHoldMs, setPassHoldMs] = useState(MATCH_PASS_SHARPEN_MS);
  const [passSettled, setPassSettled] = useState(false);

  const sample = useMemo(() => {
    if (process.env.EXPO_PUBLIC_TEST_PHOTOS !== "1") return null;
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const catalog = require("../catalog") as {
      getTestPhotoCandidates: () => {
        id: string;
        uri: string;
        emotion: string | null;
        theme: string | null;
      }[];
    };
    const rows = catalog.getTestPhotoCandidates();
    // after-pass uses a different bottom photo than "first" done shot.
    return {
      top: rows[0] ?? null,
      bottom: rows[1] ?? null,
      nextBottom: rows[2] ?? rows[1] ?? null,
    };
  }, []);
  if (!sample?.top || !sample.bottom || !sample.nextBottom) {
    return <View style={styles.root} />;
  }

  const bottomSoft = phase === "mid";
  const bottomUri = phase === "after-pass" ? sample.nextBottom.uri : sample.bottom.uri;
  const bottomMeta = phase === "after-pass" ? sample.nextBottom : sample.bottom;
  const showActions = phase === "done" || (phase === "after-pass" && passSettled);

  return (
    <View
      style={styles.root}
      accessibilityLabel={
        phase === "mid"
          ? "Match mid-load shot"
          : phase === "after-pass"
            ? passSettled
              ? "Match after-pass sharp shot"
              : "Match after-pass settling shot"
            : "Match after-load shot"
      }
      onLayout={(event) => {
        const { width: w, height: h } = event.nativeEvent.layout;
        if (w < 1 || h < 1) return;
        setBleedSize((prev) => (prev.width === w && prev.height === h ? prev : { width: w, height: h }));
      }}
    >
      <View style={styles.bleed} pointerEvents="none">
        <WaveJoin
          width={width}
          height={height}
          top={{
            uri: sample.top.uri,
            quiet: true,
            accessibilityLabel: "Your photo",
          }}
          bottom={
            phase === "after-pass"
              ? {
                  uri: bottomUri,
                  quiet: true,
                  blurIn: true,
                  blurInHoldMs: passHoldMs,
                  onSoftReady: () => {
                    // Mirror finishPassMorph timing: morph, then settle holdMs.
                    setTimeout(() => {
                      setPassHoldMs(PHOTO_BLUR_IN_MS);
                      setPassSettled(true);
                    }, MATCH_PASS_MORPH_MS);
                  },
                  accessibilityLabel: "Their photo",
                }
              : {
                  uri: bottomUri,
                  quiet: true,
                  // Soft from frame 1 while loading; sharp once "done".
                  blurRadius: bottomSoft ? PHOTO_BLUR_IN_RADIUS : undefined,
                  // First match uses blurIn settle (default hold) when done.
                  blurIn: phase === "done",
                  accessibilityLabel: "Their photo",
                }
          }
        />
      </View>

      <LinearGradient
        pointerEvents="none"
        colors={["rgba(25, 34, 36, 0)", "rgba(25, 34, 36, 0.32)"]}
        locations={[0.35, 1]}
        style={styles.bottomWash}
      />

      <View
        style={[styles.chrome, { paddingTop: insets.top + space.sm }]}
        pointerEvents="none"
      >
        <SoftIconDisc size={CLOSE_SIZE}>
          <Icon name="close" color={colors.slate} />
        </SoftIconDisc>
      </View>

      {showActions ? (
        <View
          style={[
            styles.actions,
            { paddingBottom: Math.max(insets.bottom, space.md) + space.sm },
          ]}
          pointerEvents="none"
        >
          <SoftIconDisc size={ACTION_SIZE}>
            <Icon name="close" size={28} color={colors.slate} />
          </SoftIconDisc>
          <PhotoMetaChip
            compact
            emotion={bottomMeta.emotion}
            topic={bottomMeta.theme}
          />
          <SoftIconDisc size={ACTION_SIZE}>
            {offerWave ? (
              <WaveMark width={44} />
            ) : (
              <RippleMark size={54} color={MATCH_RIPPLE_INK} animated={false} />
            )}
          </SoftIconDisc>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#000000" },
  bleed: { ...StyleSheet.absoluteFill },
  bottomWash: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: 200,
    zIndex: 2,
  },
  chrome: {
    position: "absolute",
    left: space.md,
    right: space.md,
    top: 0,
    zIndex: 4,
  },
  actions: {
    position: "absolute",
    left: space.xl,
    right: space.xl,
    bottom: 0,
    zIndex: 4,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
});
