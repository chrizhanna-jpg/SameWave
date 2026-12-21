import { Image } from "expo-image";
import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Modal, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Frost } from "@/components/Frost";
import { Icon } from "@/components/Icon";
import { Screen } from "@/components/Screen";
import { Txt } from "@/components/Txt";
import { CountryPicker } from "@/components/CountryPicker";
import { WorldMap, type WorldMapHandle } from "@/components/WorldMap";
import {
  markPlanetHomeFocusDone,
  readPlanetHomeFocusDone,
} from "@/core/planetCountryPrefs";
import { BUILD_83_SHIP_MARKER } from "@/core/planetTabFocus";
import { replacePlanetWaveCatalog } from "@/core/planetWaveCatalog";
import { countryFromLocale } from "@/device/location";
import { testPhotosBuildEnabled, withOptionalSampleWaves } from "@/core/testPhotos";
import type { Wave } from "@/core/types";
import { traceWaveMap } from "@/core/waveLoopTrace";
import { COUNTRIES, normalizeCountryCode } from "@/data/countries";
import { useAppState } from "@/state/AppState";
import { useSession } from "@/state/session";
import { useTabBarClearance } from "@/state/TabBarHeight";
import { colors, layout, space } from "@/theme";

const TOTAL_COUNTRIES = COUNTRIES.length;
const COUNTRY_CODES = new Set(COUNTRIES.map((c) => c.code));
type WaveScope = "mine" | "all";

void BUILD_83_SHIP_MARKER;

/** Preview-only demo Waves for "My waves" when account waves are empty. */
const PREVIEW_DEMO_MY_WAVES: readonly Wave[] = [
  {
    id: "preview-demo-my-wave-na-1",
    formedAt: "2026-11-20T12:00:00.000Z",
    mine: {
      photoId: "preview-demo-my-mine-1",
      uri: null,
      countryCode: "US",
      captureCountryCode: "US",
      countrySource: "photo",
      takenAt: "2026-11-20T11:00:00.000Z",
      lat: 37.7749,
      lng: -122.4194,
      theme: "travel",
      emotion: "wonder",
    },
    theirs: {
      photoId: "preview-demo-my-theirs-1",
      uri: null,
      countryCode: "MX",
      captureCountryCode: "MX",
      countrySource: "photo",
      takenAt: "2026-11-20T11:10:00.000Z",
      lat: 19.4326,
      lng: -99.1332,
      theme: "travel",
      emotion: "calm",
    },
  },
];

/** Preview-only extra Waves so All waves visibly includes "others". */
const PREVIEW_GLOBAL_OTHER_WAVES: readonly Wave[] = [
  {
    id: "preview-global-wave-na-2",
    formedAt: "2026-11-19T15:00:00.000Z",
    mine: {
      photoId: "preview-global-mine-2",
      uri: null,
      countryCode: "BR",
      captureCountryCode: "BR",
      countrySource: "photo",
      takenAt: "2026-11-19T14:20:00.000Z",
      lat: -23.5505,
      lng: -46.6333,
      theme: "travel",
      emotion: "joy",
    },
    theirs: {
      photoId: "preview-global-theirs-2",
      uri: null,
      countryCode: "AR",
      captureCountryCode: "AR",
      countrySource: "photo",
      takenAt: "2026-11-19T14:35:00.000Z",
      lat: -34.6037,
      lng: -58.3816,
      theme: "travel",
      emotion: "wonder",
    },
  },
  {
    id: "preview-global-wave-na-3",
    formedAt: "2026-11-18T08:10:00.000Z",
    mine: {
      photoId: "preview-global-mine-3",
      uri: null,
      countryCode: "CA",
      captureCountryCode: "CA",
      countrySource: "photo",
      takenAt: "2026-11-18T07:45:00.000Z",
      lat: 43.6511,
      lng: -79.347,
      theme: "city",
      emotion: "calm",
    },
    theirs: {
      photoId: "preview-global-theirs-3",
      uri: null,
      countryCode: "US",
      captureCountryCode: "US",
      countrySource: "photo",
      takenAt: "2026-11-18T08:00:00.000Z",
      lat: 40.7128,
      lng: -74.006,
      theme: "city",
      emotion: "wonder",
    },
  },
];

/** Distinct countries a Wave arrived from (their side), known in the app set. */
function countriesReachedFromWaves(waves: Wave[]): number {
  const codes = new Set<string>();
  for (const wave of waves) {
    const code = normalizeCountryCode(wave.theirs.countryCode);
    if (code && COUNTRY_CODES.has(code)) codes.add(code);
  }
  return codes.size;
}

/**
 * Planet tab (route `map`): keepsake map of past Waves.
 * Preview sample Waves land here only after a local match-back (or live sync)
 * — fixtures are not auto-seeded onto an empty map.
 */
export default function MapScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const session = useSession();
  const { waves, wavesKnown, countryCode, setCountry, sync, syncNow, backend } = useAppState();
  const accountId = session.status === "signedIn" ? session.accountId : "";
  const { height: windowHeight } = useWindowDimensions();
  const [scope, setScope] = useState<WaveScope>("all");
  const [planetWaves, setPlanetWaves] = useState<Wave[]>([]);
  const [planetWavesKnown, setPlanetWavesKnown] = useState(false);
  const [drawingIds, setDrawingIds] = useState<string[]>([]);
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [countryPromptOpen, setCountryPromptOpen] = useState(false);
  const drawn = useRef(new Set<string>());
  const firstPass = useRef(true);
  const mapRef = useRef<WorldMapHandle>(null);
  const pickerHeight = Math.min(520, Math.round(windowHeight * 0.62));

  // Same as Waves tab: refresh on focus so newly caught Waves paint here
  // without requiring a trip through the Waves list first.
  useFocusEffect(
    useCallback(() => {
      traceWaveMap("tabFocus", {
        waveCount: waves.length,
        waveIds: waves.map((w) => w.id),
        mounted: true,
        detail: `wavesKnown=${wavesKnown} sync=${sync}`,
      });
      void syncNow({ force: true });
      let cancelled = false;
      void (async () => {
        try {
          const remote = await backend.listPlanetWaves();
          if (cancelled) return;
          setPlanetWaves(remote);
          setPlanetWavesKnown(true);
        } catch {
          if (!cancelled) setPlanetWavesKnown(true);
        }
      })();
      if (!countryCode) setCountryPromptOpen(true);
      return () => {
        cancelled = true;
      };
      // Intentionally omit waves / wavesKnown / sync — identity churn re-fired sync
      // and listPlanetWaves, cancelling in-flight responses (~2 GET/sec loop).
      // eslint-disable-next-line react-hooks/exhaustive-deps -- focus-only refresh
    }, [syncNow, backend, countryCode]),
  );

  const confirmPlanetCountry = useCallback(
    async (code: string) => {
      const hadCountry = Boolean(countryCode);
      await setCountry(code);
      setCountryPromptOpen(false);
      if (hadCountry) return;
      if (!accountId) return;
      const focusDone = await readPlanetHomeFocusDone(accountId);
      if (focusDone) return;
      await markPlanetHomeFocusDone(accountId);
      mapRef.current?.focusCountry(code);
    },
    [accountId, countryCode, setCountry],
  );

  const mineWaves = useMemo(
    () =>
      withOptionalSampleWaves(waves, {
        // Pass-through for live account waves; no auto-seed.
        useSamplePhotos: testPhotosBuildEnabled(),
      }),
    [waves],
  );

  const scopedMineWaves = useMemo(() => {
    if (!testPhotosBuildEnabled()) return mineWaves;
    if (mineWaves.length > 0) return mineWaves;
    return [...PREVIEW_DEMO_MY_WAVES];
  }, [mineWaves]);

  const allWaves = useMemo(() => {
    if (testPhotosBuildEnabled()) {
      const out = [...scopedMineWaves];
      const seen = new Set(out.map((w) => w.id));
      for (const wave of PREVIEW_GLOBAL_OTHER_WAVES) {
        if (seen.has(wave.id)) continue;
        seen.add(wave.id);
        out.push(wave);
      }
      return out;
    }
    if (planetWavesKnown && planetWaves.length > 0) return planetWaves;
    return scopedMineWaves;
  }, [scopedMineWaves, planetWaves, planetWavesKnown]);

  useEffect(() => {
    if (testPhotosBuildEnabled()) {
      replacePlanetWaveCatalog(allWaves);
      return;
    }
    if (planetWavesKnown) replacePlanetWaveCatalog(planetWaves);
  }, [allWaves, planetWaves, planetWavesKnown]);

  const mapWaves = scope === "all" ? allWaves : scopedMineWaves;
  const waveCount = mapWaves.length;
  const mineWaveIds = useMemo(() => scopedMineWaves.map((w) => w.id), [scopedMineWaves]);

  const countriesReached = useMemo(
    () => countriesReachedFromWaves(mapWaves),
    [mapWaves],
  );

  useEffect(() => {
    if (mapWaves.length === 0) return;
    if (firstPass.current) {
      firstPass.current = false;
      for (const wave of mapWaves) drawn.current.add(wave.id);
      return;
    }
    const fresh = mapWaves.map((w) => w.id).filter((id) => !drawn.current.has(id));
    if (fresh.length === 0) return;
    for (const id of fresh) drawn.current.add(id);
    setDrawingIds(fresh);
    const timer = setTimeout(() => setDrawingIds([]), 3200);
    return () => clearTimeout(timer);
  }, [mapWaves]);

  const wavesCatalogKnown = scope === "all" ? planetWavesKnown && wavesKnown : wavesKnown;
  const empty = wavesCatalogKnown && waveCount === 0;
  const unreachable =
    !wavesCatalogKnown && (sync === "offline" || sync === "failed");
  const countLabel = waveCount === 1 ? "1 Wave" : `${waveCount} Waves`;
  const countriesLabel = `${countriesReached} of ${TOTAL_COUNTRIES} countries`;

  const tabClearance = useTabBarClearance(space.xs);

  const openWave = (id: string) => {
    // from=map so Wave SoftIconDisc X returns here (preserves tab + map view).
    router.push({ pathname: "/wave/[id]", params: { id, from: "map" } });
  };

  const openPhoto = (waveId: string, photoId: string) => {
    const wave = mapWaves.find((w) => w.id === waveId);
    if (!wave) return;
    const side = wave.mine.photoId === photoId ? wave.mine : wave.theirs;
    if (side.uri) {
      setPhotoUri(side.uri);
      return;
    }
    // No local URI — open the paired view focused on the ceremony.
    openWave(waveId);
  };

  return (
    <Screen bare scene="none">
      <View style={[styles.fill, { paddingTop: insets.top + space.sm, paddingBottom: tabClearance }]}>
        {/* Fixed above the map — not inside WorldMap's pan/zoom layer. */}
        <Frost
          kind="bar"
          style={styles.countBar}
          contentStyle={styles.countPad}
        >
          <View style={styles.scopeRow}>
            <SegmentButton
              label="My waves"
              active={scope === "mine"}
              onPress={() => setScope("mine")}
            />
            <SegmentButton
              label="All waves"
              active={scope === "all"}
              onPress={() => setScope("all")}
            />
          </View>
          <Txt
            variant="quiet"
            tone="secondary"
            accessibilityLabel={`Planet filter: ${scope === "all" ? "All waves" : "My waves"}`}
            style={styles.scopeMeta}
          >
            {scope === "all" ? "All waves" : "My waves"}
          </Txt>
        </Frost>
        <View style={styles.map} collapsable={false}>
          {/*
            Stable instance across focus — no key flip on sync/scope so the
            SVG projection and gesture handlers are not torn down on tab leave.
          */}
          <WorldMap
            ref={mapRef}
            waves={mapWaves}
            mineWaveIds={mineWaveIds}
            homeCountry={countryCode}
            drawingIds={drawingIds}
            onOpenWave={openWave}
            onOpenPhoto={openPhoto}
          />
        </View>
        <Frost kind="bar" style={styles.countFooter} contentStyle={styles.countFooterPad}>
          <Txt
            variant="quiet"
            tone="secondary"
            accessibilityLabel={`${countLabel}. ${countriesLabel}`}
            style={styles.countFooterText}
          >
            {countLabel} {"  \u00b7  "} {countriesLabel}
          </Txt>
        </Frost>
        {unreachable ? (
          <Frost kind="card" style={styles.wordsCard} contentStyle={styles.words}>
            <Txt tone="secondary" center>
              Can't reach SameWave right now
            </Txt>
          </Frost>
        ) : empty ? (
          <Frost kind="card" style={styles.wordsCard} contentStyle={styles.words}>
            <Txt variant="quiet" tone="quiet" center style={styles.body}>
              Move between My waves and All waves to explore the map.
            </Txt>
          </Frost>
        ) : (
          <View style={styles.wordsSpacer} />
        )}
      </View>

      <Modal
        visible={countryPromptOpen}
        animationType="fade"
        transparent
        onRequestClose={() => undefined}
      >
        <View style={styles.countryScrim}>
          <Frost kind="card" style={styles.countryCard} contentStyle={styles.countryPad}>
            <View style={{ height: pickerHeight }}>
              <CountryPicker
                title="Where do you live?"
                initial={countryFromLocale()}
                confirmLabel="Continue"
                onConfirm={confirmPlanetCountry}
              />
            </View>
          </Frost>
        </View>
      </Modal>

      <Modal visible={Boolean(photoUri)} animationType="fade" onRequestClose={() => setPhotoUri(null)}>
        <View style={[styles.photoRoot, { paddingTop: insets.top + space.sm }]}>
          <Pressable
            onPress={() => setPhotoUri(null)}
            hitSlop={layout.hitSlop}
            accessibilityRole="button"
            accessibilityLabel="Close"
            style={styles.photoClose}
          >
            <Icon name="close" color={colors.white} size={28} />
          </Pressable>
          {photoUri ? (
            <Image source={{ uri: photoUri }} style={styles.photoFull} contentFit="contain" />
          ) : null}
        </View>
      </Modal>
    </Screen>
  );
}

function SegmentButton({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={[styles.scopeBtn, active ? styles.scopeBtnActive : null]}
    >
      <Txt tone={active ? "primary" : "secondary"} center style={styles.scopeText}>
        {label}
      </Txt>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  countBar: {
    marginHorizontal: space.md,
    marginBottom: space.sm,
    alignSelf: "stretch",
  },
  countPad: {
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    justifyContent: "center",
    gap: space.xs,
  },
  scopeRow: {
    flexDirection: "row",
    gap: space.sm,
  },
  scopeBtn: {
    flex: 1,
    minHeight: 36,
    borderRadius: layout.iconButtonSize / 2,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    justifyContent: "center",
    paddingHorizontal: space.sm,
  },
  scopeBtnActive: {
    borderColor: colors.waterSoft,
    backgroundColor: colors.softAccent,
  },
  scopeText: {
    fontSize: 13,
  },
  scopeMeta: { marginTop: 2, opacity: 0.85 },
  /** flex + minHeight so the map never collapses to 0 when siblings layout. */
  map: { flex: 1, minHeight: 220, alignSelf: "stretch" },
  countFooter: {
    marginHorizontal: space.md,
    marginTop: space.xs,
    marginBottom: space.xs,
    alignSelf: "stretch",
  },
  countFooterPad: {
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    justifyContent: "center",
  },
  countFooterText: {
    textAlign: "center",
  },
  wordsCard: { marginHorizontal: space.md, marginBottom: space.sm },
  words: {
    minHeight: 72,
    justifyContent: "center",
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    gap: space.xs,
  },
  /** No dead band under the map when Waves are present. */
  wordsSpacer: { height: 0 },
  body: { marginTop: space.xs },
  photoRoot: {
    flex: 1,
    backgroundColor: "#000",
    justifyContent: "center",
  },
  photoClose: {
    position: "absolute",
    left: space.md,
    top: space.md,
    zIndex: 2,
    padding: space.sm,
  },
  photoFull: { width: "100%", height: "100%" },
  countryScrim: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.35)",
    justifyContent: "center",
    paddingHorizontal: space.md,
  },
  countryCard: { alignSelf: "stretch" },
  countryPad: {
    paddingHorizontal: space.lg,
    paddingVertical: space.lg,
  },
});
