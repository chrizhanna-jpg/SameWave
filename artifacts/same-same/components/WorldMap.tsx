import { geoEqualEarth, geoPath } from "d3-geo";
import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Animated,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
} from "react-native";
import {
  GestureHandlerRootView,
  PanGestureHandler,
  PinchGestureHandler,
  State,
  TapGestureHandler,
  type HandlerStateChangeEvent,
  type PanGestureHandlerEventPayload,
  type PanGestureHandlerGestureEvent,
  type PinchGestureHandlerEventPayload,
  type PinchGestureHandlerGestureEvent,
  type TapGestureHandlerEventPayload,
} from "react-native-gesture-handler";
import Svg, { Circle, G, Path } from "react-native-svg";
import { feature } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import land110 from "world-atlas/land-110m.json";

import {
  buildClusteredView,
  CITY_MERGE_KM,
  CLUSTER_BADGE_SIZE,
  CLUSTER_SCREEN_PX,
  focusBounds,
  frameTransform,
  incrementalPinchStep,
  isStickyStack,
  lineAt,
  type MapCluster,
  type MapLine,
  type PinchPrev,
  type Point,
} from "@/core/mapGeometry";
import { Photo } from "@/components/Photo";
import { PhotoMetaChip } from "@/components/PhotoMetaChip";
import {
  isApproximateCountrySource,
  type CaptureCountrySource,
} from "@/core/captureCountry";
import type { Wave } from "@/core/types";
import { traceWaveMap } from "@/core/waveLoopTrace";
import { waveListPlace, waveListWhen } from "@/core/waveListMeta";
import { centroidLonLatForCountry } from "@/data/countryCentroids";
import { uiShotsBuildEnabled } from "@/core/uiShots";
import { coordsHere, countryFromLocale } from "@/device/location";
import { useReducedMotion } from "@/device/motion";
import { useAppState } from "@/state/AppState";
import { colors, motion, space, type as typeStyle } from "@/theme";

function sideSource(
  side: Wave["mine"],
  rippleSource: CaptureCountrySource | null | undefined,
): CaptureCountrySource | null {
  return rippleSource ?? side.countrySource ?? null;
}

function sideApproximate(
  side: Wave["mine"],
  rippleSource: CaptureCountrySource | null | undefined,
): boolean {
  return isApproximateCountrySource(sideSource(side, rippleSource));
}

/** Side-by-side thumb size for the city-stack pull-up list. */
const LIST_THUMB = 64;

const topology = land110 as unknown as Topology;
const land = feature(topology, topology.objects.land as GeometryCollection);

/** Width of the Equal Earth world divided by its height. */
const WORLD_ASPECT = 2.054;
/** How close a touch has to be to a line (screen px). */
const LINE_TOUCH_SCREEN = 18;
/** Minimum pin hit target (screen px diameter → radius). */
const MARKER_HIT_R = CLUSTER_SCREEN_PX / 2;
/** Invisible mid-path hit target in screen pixels. */
const MIDPOINT_HIT_SCREEN = 14;
/** Visual pin — screen-fixed, smaller than the 44px hit area. */
const PIN_OUTER_R = 5;
const PIN_CORE_R = 1.75;
const PIN_STROKE = 1.25;
/** Count badge diameter (screen px). Local so StyleSheet never sees an undefined import. */
const BADGE_SIZE = CLUSTER_BADGE_SIZE ?? 24;
/** @deprecated alias kept so any stale reference cannot crash the bundle. */
const BADGE_R = BADGE_SIZE / 2;
const MIN_SCALE = 1;
const MAX_SCALE = 12;
/** Coastline stroke in screen px — paired with vectorEffect non-scaling-stroke. */
const LAND_STROKE_PX = 1.25;
/** Wave thread stroke in screen px (non-scaling). */
const THREAD_STROKE_PX = 2;

export type WorldMapHandle = {
  /** Centre on a home-country code once (e.g. after first Planet pick). Does not reset opening frame. */
  focusCountry: (countryCode: string) => void;
};

interface Props {
  waves: readonly Wave[];
  /** Wave ids that belong to the signed-in user (for line colour in All waves). */
  mineWaveIds?: readonly string[];
  /** Fallback centre when device GPS is unavailable (home / base country). */
  homeCountry: string | null;
  /** Waves whose threads should draw themselves like a travelling ripple. */
  drawingIds?: readonly string[];
  /** Line or mid-path tap → paired Wave view. */
  onOpenWave: (waveId: string) => void;
  /** Current (mine) photo marker tap → full-screen / detail. */
  onOpenPhoto: (waveId: string, photoId: string) => void;
}

/** Opening zoom around the user (or home country) — regional, not world, not a pin cluster. */
const OPEN_USER_SCALE = 2.4;

/**
 * Keepsake map: fills the tab, opens centred on the user's location (GPS, else
 * home country), then pinch-zoom and pan. Pins stay screen-fixed; overlapping
 * ones merge into a count badge at their true geographic spot and split apart
 * as you zoom in. Opening does not frame wave clusters (e.g. North America demo).
 */
export const WorldMap = forwardRef<WorldMapHandle, Props>(function WorldMap(
  { waves, mineWaveIds, homeCountry, drawingIds = [], onOpenWave, onOpenPhoto },
  ref,
) {
  const reduced = useReducedMotion();
  const { ripples } = useAppState();
  /**
   * Seed a real box before the first onLayout so the SVG is never stuck at
   * null (blank map) when flex height resolves late or after a tab remount.
   */
  const win = useWindowDimensions();
  const [box, setBox] = useState<{ width: number; height: number }>(() => ({
    width: Math.max(1, win.width),
    height: Math.max(220, Math.round(win.height * 0.45)),
  }));
  const onLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    if (width <= 0 || height <= 0) {
      traceWaveMap("onLayout.zero", {
        width,
        height,
        waveCount: waves.length,
        rejected: true,
        detail: "layout reported non-positive size — keeping seeded box",
      });
      return;
    }
    setBox((current) =>
      current && current.width === width && current.height === height ? current : { width, height },
    );
    traceWaveMap("onLayout", {
      width,
      height,
      waveCount: waves.length,
      waveIds: waves.map((w) => w.id),
      region: `seeded→${Math.round(width)}x${Math.round(height)}`,
    });
  };

  useEffect(() => {
    traceWaveMap("mount", {
      width: box.width,
      height: box.height,
      waveCount: waves.length,
      waveIds: waves.map((w) => w.id),
      mounted: true,
      region: "seeded",
    });
    return () => {
      traceWaveMap("unmount", {
        waveCount: waves.length,
        waveIds: waves.map((w) => w.id),
        mounted: false,
        detail: "WorldMap unmounted — tiles/region will rebuild on next mount",
      });
    };
    // Mount/unmount only — wave churn is traced from map screen focus.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const map = useMemo(() => {
    const height = Math.max(box.height, 220);
    const width = Math.max(box.width, Math.round(height * WORLD_ASPECT));
    const fittedHeight = Math.max(box.height, Math.round(width / WORLD_ASPECT));
    const projection = geoEqualEarth().fitSize([width, fittedHeight], { type: "Sphere" });
    const project = (code: string): Point | null => {
      const lonLat = centroidLonLatForCountry(code);
      if (!lonLat) return null;
      const xy = projection([lonLat[0], lonLat[1]] as [number, number]);
      return xy ? { x: xy[0], y: xy[1] } : null;
    };
    const projectLonLat = (lonLat: [number, number]): Point | null => {
      const xy = projection([lonLat[0], lonLat[1]]);
      return xy ? { x: xy[0], y: xy[1] } : null;
    };
    const landPath = geoPath(projection)(land) ?? "";
    return {
      width,
      height: fittedHeight,
      landPath,
      project,
      projectLonLat,
      loopSize: Math.max(22, fittedHeight * 0.08),
    };
  }, [box]);

  useEffect(() => {
    if (!map) return;
    traceWaveMap("projection", {
      width: map.width,
      height: map.height,
      waveCount: waves.length,
      waveIds: waves.map((w) => w.id),
      region: map.landPath ? `landPathChars=${map.landPath.length}` : "empty-land",
      rejected: !map.landPath,
      detail: `box=${box.width}x${box.height}`,
    });
  }, [map, box.width, box.height, waves]);

  /**
   * Allow pinch-zooming out far enough to frame the whole world on tall screens.
   * We keep the existing zoom-in ceiling/gesture model unchanged.
   */
  const minScale = useMemo(() => {
    if (!map || !box) return MIN_SCALE;
    const fitX = box.width / map.width;
    const fitY = box.height / map.height;
    // WORLD_ASPECT > phone aspect, so fitX usually governs. Keep a tiny floor.
    const fitWorld = Math.min(fitX, fitY);
    // Leave margin so every continent can be framed at once on tall phones.
    return Math.max(0.12, Math.min(MIN_SCALE, fitWorld * 0.88));
  }, [map, box]);

  const scale = useRef(new Animated.Value(1)).current;
  const translateX = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(0)).current;
  /** Keeps pin chrome screen-fixed while the pin layer zooms (1 / scale). */
  const invScale = useRef(new Animated.Value(1)).current;
  /**
   * Land + wave threads live in this SVG group. Matrix is updated via
   * setNativeProps (not a parent View scale) so coastlines stay vector-crisp
   * at high zoom instead of shimmering from upscaled raster edges.
   */
  const mapGroupRef = useRef<React.ElementRef<typeof G>>(null);
  /** Previous pinch sample for incremental focal maths (reset at BEGAN). */
  const pinchPrev = useRef<PinchPrev>({ pinchScale: 1, focalX: 0, focalY: 0 });
  const pan0 = useRef({ x: 0, y: 0 });
  const live = useRef({ scale: 1, x: 0, y: 0 });
  const framedFor = useRef<string>("");
  /**
   * React view state is for clustering only. Updating it every pinch frame
   * rebuilt clusters mid-gesture → flicker. Gesture frames drive Animated
   * pin transforms + SVG matrix; we commit here on end.
   */
  const [view, setView] = useState({ scale: 1, x: 0, y: 0 });
  /** SVG paint transform — updated every gesture frame so web still moves land. */
  const [paint, setPaint] = useState({ scale: 1, x: 0, y: 0 });
  const [clusterList, setClusterList] = useState<MapCluster | null>(null);

  const applyMapMatrix = useCallback((s: number, x: number, y: number) => {
    // SVG matrix(a,b,c,d,e,f) → scale + translate in map space.
    mapGroupRef.current?.setNativeProps({
      matrix: [s, 0, 0, s, x, y],
    });
  }, []);

  // Re-apply after layout/remount so the group isn't stuck at identity.
  useEffect(() => {
    if (!map) return;
    applyMapMatrix(live.current.scale, live.current.x, live.current.y);
  }, [map, applyMapMatrix]);

  const applyLiveTransform = useCallback(
    (next: { scale: number; x: number; y: number }) => {
      live.current = next;
      scale.setValue(next.scale);
      translateX.setValue(next.x);
      translateY.setValue(next.y);
      invScale.setValue(1 / Math.max(next.scale, 0.05));
      applyMapMatrix(next.scale, next.x, next.y);
      // Keep SVG in sync on web where setNativeProps on <G> is a no-op.
      setPaint((current) =>
        current.scale === next.scale && current.x === next.x && current.y === next.y
          ? current
          : next,
      );
    },
    [scale, translateX, translateY, invScale, applyMapMatrix],
  );

  const commitView = useCallback(
    (next: { scale: number; x: number; y: number }) => {
      applyLiveTransform(next);
      setView((current) =>
        current.scale === next.scale && current.x === next.x && current.y === next.y
          ? current
          : next,
      );
    },
    [applyLiveTransform],
  );

  const mineWaveIdSet = useMemo(() => new Set(mineWaveIds ?? waves.map((w) => w.id)), [mineWaveIds, waves]);

  const waveInputs = useMemo(
    () =>
      waves.map((wave) => {
        const mineRipple = ripples.find((r) => r.photoId === wave.mine.photoId);
        const mineApprox = sideApproximate(wave.mine, mineRipple?.captureCountrySource);
        const theirsApprox = sideApproximate(wave.theirs, null);
        return {
          id: wave.id,
          ownedByMe: mineWaveIdSet.has(wave.id),
          mine: wave.mine.countryCode,
          theirs: wave.theirs.countryCode,
          mineLonLat:
            !mineApprox && wave.mine.lng != null && wave.mine.lat != null
              ? ([wave.mine.lng, wave.mine.lat] as [number, number])
              : null,
          theirsLonLat:
            !theirsApprox && wave.theirs.lng != null && wave.theirs.lat != null
              ? ([wave.theirs.lng, wave.theirs.lat] as [number, number])
              : null,
          mineApproximate: mineApprox,
          theirsApproximate: theirsApprox,
        };
      }),
    [waves, ripples, mineWaveIdSet],
  );

  // Quantise scale so clusters rebuild ~10× per zoom step, not every pan frame.
  const clusterScale = Math.round(view.scale * 10) / 10;

  const geometry = useMemo(() => {
    if (!map) return { lines: [] as MapLine[], clusters: [] as MapCluster[] };
    const opts = {
      loopSize: map.loopSize,
      fallbackCountry: homeCountry,
      viewScale: clusterScale,
      clusterScreenPx: CLUSTER_SCREEN_PX,
      mapWidth: map.width,
      cityMergeKm: CITY_MERGE_KM,
    };
    const clustered = buildClusteredView(waveInputs, map.project, opts, map.projectLonLat);
    // Restore real photo ids on single-member clusters.
    const clusters = clustered.clusters.map((c) => {
      if (c.count !== 1) return c;
      const m = c.members[0]!;
      const wave = waves.find((w) => w.id === m.waveId);
      if (!wave) return c;
      const photoId = m.side === "mine" ? wave.mine.photoId : wave.theirs.photoId;
      return {
        ...c,
        members: [{ ...m, photoId }],
      };
    });
    return { lines: clustered.lines, clusters };
  }, [map, waveInputs, homeCountry, clusterScale, waves]);

  const clampPan = useCallback(
    (s: number, x: number, y: number) => {
      if (!map || !box) return { x, y };
      const worldW = map.width * s;
      const worldH = map.height * s;
      const loX = worldW <= box.width ? (box.width - worldW) / 2 : box.width - worldW;
      const hiX = worldW <= box.width ? (box.width - worldW) / 2 : 0;
      const loY = worldH <= box.height ? (box.height - worldH) / 2 : box.height - worldH;
      const hiY = worldH <= box.height ? (box.height - worldH) / 2 : 0;
      return {
        x: Math.min(Math.max(x, Math.min(loX, hiX)), Math.max(loX, hiX)),
        y: Math.min(Math.max(y, Math.min(loY, hiY)), Math.max(loY, hiY)),
      };
    },
    [map, box],
  );

  const zoomToBounds = useCallback(
    (points: readonly Point[], minScaleBump = 1.35) => {
      if (!map || !box || points.length === 0) return;
      const bounds = focusBounds([...points], points[0] ?? null, 1) ?? {
        minX: points[0]!.x - 20,
        minY: points[0]!.y - 20,
        maxX: points[0]!.x + 20,
        maxY: points[0]!.y + 20,
      };
      const floor = Math.max(live.current.scale * minScaleBump, minScale);
      const next = frameTransform(bounds, box, {
        padding: 56,
        minScale: Math.min(MAX_SCALE, floor),
        maxScale: MAX_SCALE,
      });
      const clamped = clampPan(next.scale, next.x, next.y);
      commitView({ scale: next.scale, x: clamped.x, y: clamped.y });
    },
    [map, box, clampPan, commitView, minScale],
  );

  const fitWorldView = useCallback(() => {
    if (!map || !box) return null;
    const s = minScale;
    const next = {
      scale: s,
      x: (box.width - map.width * s) / 2,
      y: (box.height - map.height * s) / 2,
    };
    const clamped = clampPan(next.scale, next.x, next.y);
    commitView({ scale: next.scale, x: clamped.x, y: clamped.y });
    return { scale: next.scale, x: clamped.x, y: clamped.y, minScale };
  }, [map, box, minScale, clampPan, commitView]);

  /** Centre the viewport on a map point at a fixed regional scale. */
  const centerOnPoint = useCallback(
    (point: Point, preferredScale = OPEN_USER_SCALE) => {
      if (!map || !box) return null;
      const s = Math.max(minScale, Math.min(MAX_SCALE, preferredScale));
      const next = {
        scale: s,
        x: box.width / 2 - point.x * s,
        y: box.height / 2 - point.y * s,
      };
      const clamped = clampPan(next.scale, next.x, next.y);
      commitView({ scale: next.scale, x: clamped.x, y: clamped.y });
      return { scale: next.scale, x: clamped.x, y: clamped.y };
    },
    [map, box, minScale, clampPan, commitView],
  );

  /**
   * Opening frame: device GPS → home/base country → locale region → world.
   * Never frames wave pin clusters (preview North America demos must not pull focus).
   */
  const fitUserLocationView = useCallback(async () => {
    if (!map || !box) return null;
    const coords = await coordsHere({ educate: false });
    if (coords) {
      const point = map.projectLonLat([coords.longitude, coords.latitude]);
      if (point) return centerOnPoint(point);
    }
    const fallbackCode = homeCountry ?? countryFromLocale();
    if (fallbackCode) {
      const home = map.project(fallbackCode);
      if (home) return centerOnPoint(home);
    }
    return fitWorldView();
  }, [map, box, homeCountry, centerOnPoint, fitWorldView]);

  const focusCountry = useCallback(
    (countryCode: string) => {
      if (!map) return;
      const point = map.project(countryCode);
      if (point) centerOnPoint(point);
    },
    [map, centerOnPoint],
  );

  useImperativeHandle(ref, () => ({ focusCountry }), [focusCountry]);

  /**
   * Preview/test helper only — frames the densest pin cluster (old opening behaviour).
   * Not used for the Map tab's first paint.
   */
  const fitRegionView = useCallback(() => {
    if (!map || !box) return null;
    const seed = buildClusteredView(
      waveInputs,
      map.project,
      {
        loopSize: map.loopSize,
        fallbackCountry: homeCountry,
        viewScale: 2.5,
        clusterScreenPx: CLUSTER_SCREEN_PX,
        mapWidth: map.width,
        cityMergeKm: CITY_MERGE_KM,
      },
      map.projectLonLat,
    );
    const home = homeCountry ? map.project(homeCountry) : null;
    const pinPoints = seed.clusters.map((c) => c.point);
    const lineTips = seed.lines.map((l) => l.tip);
    const bounds = focusBounds([...pinPoints, ...lineTips], home);
    let next: { scale: number; x: number; y: number };
    if (bounds) {
      next = frameTransform(bounds, box, {
        padding: 48,
        minScale,
        maxScale: 5,
      });
    } else if (home) {
      return centerOnPoint(home, 2.2);
    } else {
      return fitWorldView();
    }
    const clamped = clampPan(next.scale, next.x, next.y);
    commitView({ scale: next.scale, x: clamped.x, y: clamped.y });
    return { scale: next.scale, x: clamped.x, y: clamped.y };
  }, [map, box, waveInputs, homeCountry, minScale, clampPan, commitView, centerOnPoint, fitWorldView]);

  // Frame once for this map box size. Do NOT re-frame when My/All scope changes —
  // that was resetting pinch zoom-out back onto a regional Americas cluster.
  useEffect(() => {
    if (!map || !box) return;
    const key = `${map.width}x${map.height}`;
    if (framedFor.current === key) return;
    framedFor.current = key;
    void fitUserLocationView();
  }, [map, box, fitUserLocationView]);

  // Preview/UI-shot capture helper: force whole-world / region framing from Playwright.
  useEffect(() => {
    if (!uiShotsBuildEnabled() || typeof window === "undefined") return;
    const host = window as Window & {
      __SAMEWAVE_MAP__?: {
        fitWorld: () => unknown;
        fitRegion: () => unknown;
        fitUser: () => unknown;
        getView: () => { scale: number; x: number; y: number; minScale: number };
      };
    };
    host.__SAMEWAVE_MAP__ = {
      fitWorld: () => fitWorldView(),
      fitRegion: () => fitRegionView(),
      fitUser: () => fitUserLocationView(),
      getView: () => ({ ...live.current, minScale }),
    };
    return () => {
      delete host.__SAMEWAVE_MAP__;
    };
  }, [fitWorldView, fitRegionView, fitUserLocationView, minScale]);

  const onPinchGestureEvent = useCallback(
    (event: PinchGestureHandlerGestureEvent) => {
      const { scale: pinchScale, focalX, focalY, numberOfPointers } = event.nativeEvent;
      const stepped = incrementalPinchStep(
        live.current,
        pinchPrev.current,
        { pinchScale, focalX, focalY, numberOfPointers },
        { minScale, maxScale: MAX_SCALE },
      );
      if (!stepped.applied) return;
      pinchPrev.current = stepped.prev;
      const pan = clampPan(stepped.live.scale, stepped.live.x, stepped.live.y);
      // Animated only — no React setState (avoids SVG/cluster flicker).
      applyLiveTransform({ scale: stepped.live.scale, x: pan.x, y: pan.y });
    },
    [clampPan, applyLiveTransform, minScale],
  );

  const onPinchStateChange = useCallback(
    (event: HandlerStateChangeEvent<PinchGestureHandlerEventPayload>) => {
      const { state, focalX, focalY } = event.nativeEvent;
      if (state === State.BEGAN) {
        // Incremental baseline: gesture scale starts at 1 under the fingers.
        pinchPrev.current = { pinchScale: 1, focalX, focalY };
      }
      // When a finger lifts, re-baseline pan from the live transform so the
      // remaining finger can drag without a jump, and commit React view for
      // clustering / stroke width.
      if (
        state === State.END ||
        state === State.CANCELLED ||
        state === State.FAILED
      ) {
        pan0.current = { x: live.current.x, y: live.current.y };
        commitView({ ...live.current });
      }
    },
    [commitView],
  );

  const onPanGestureEvent = useCallback(
    (event: PanGestureHandlerGestureEvent) => {
      const next = clampPan(
        live.current.scale,
        pan0.current.x + event.nativeEvent.translationX,
        pan0.current.y + event.nativeEvent.translationY,
      );
      applyLiveTransform({ scale: live.current.scale, x: next.x, y: next.y });
    },
    [clampPan, applyLiveTransform],
  );

  const onPanStateChange = useCallback(
    (event: HandlerStateChangeEvent<PanGestureHandlerEventPayload>) => {
      if (event.nativeEvent.state === State.BEGAN) {
        pan0.current = { x: live.current.x, y: live.current.y };
      }
      if (
        event.nativeEvent.state === State.END ||
        event.nativeEvent.state === State.CANCELLED ||
        event.nativeEvent.state === State.FAILED
      ) {
        commitView({ ...live.current });
      }
    },
    [commitView],
  );

  const onMapPress = useCallback(
    (screenX: number, screenY: number) => {
      const s = live.current.scale || 1;
      for (const cluster of geometry.clusters) {
        const sx = cluster.point.x * s + live.current.x;
        const sy = cluster.point.y * s + live.current.y;
        if (Math.hypot(sx - screenX, sy - screenY) > MARKER_HIT_R) continue;
        if (cluster.count > 1) {
          // City-level sticky stack → list. Zoom-only merge → zoom in to split.
          if (isStickyStack(cluster, CITY_MERGE_KM)) {
            setClusterList(cluster);
          } else {
            zoomToBounds(cluster.members.map((m) => m.point));
          }
          return;
        }
        const only = cluster.members[0]!;
        onOpenPhoto(only.waveId, only.photoId);
        return;
      }
      const mapPoint = {
        x: (screenX - live.current.x) / s,
        y: (screenY - live.current.y) / s,
      };
      const line = lineAt(geometry.lines, mapPoint, LINE_TOUCH_SCREEN / s);
      if (line) onOpenWave(line.waveId);
    },
    [geometry.lines, geometry.clusters, onOpenPhoto, onOpenWave, zoomToBounds],
  );

  return (
    <GestureHandlerRootView style={styles.fill} onLayout={onLayout} collapsable={false}>
      {map ? (
        <PinchGestureHandler onGestureEvent={onPinchGestureEvent} onHandlerStateChange={onPinchStateChange}>
          <Animated.View style={styles.fill}>
            <PanGestureHandler
              onGestureEvent={onPanGestureEvent}
              onHandlerStateChange={onPanStateChange}
              minPointers={1}
              maxPointers={1}
              avgTouches
              minDist={8}
            >
              <Animated.View style={styles.fill}>
                <TapGestureHandler
                  onHandlerStateChange={(
                    event: HandlerStateChangeEvent<TapGestureHandlerEventPayload>,
                  ) => {
                    if (event.nativeEvent.state !== State.END) return;
                    onMapPress(event.nativeEvent.x, event.nativeEvent.y);
                  }}
                >
                  <Animated.View style={styles.fill}>
                    {/*
                      Land + threads: SVG-group matrix (setNativeProps), not a
                      parent View scale. View-scaling rasterises the SVG then
                      upscales it — coastlines shimmer worse the closer you zoom.
                      vectorEffect keeps stroke width screen-constant at max zoom.
                    */}
                    <Svg
                        width={box.width}
                        height={box.height}
                        style={StyleSheet.absoluteFill}
                        pointerEvents="none"
                      >
                        <G
                          ref={mapGroupRef}
                          // Commit-driven matrix so web (no setNativeProps) still
                          // paints full-world zoom-out. Native pinch keeps using
                          // setNativeProps mid-gesture for crisp updates.
                          transform={`matrix(${paint.scale},0,0,${paint.scale},${paint.x},${paint.y})`}
                        >
                          <Path
                            d={map.landPath}
                            fill={colors.mapLand}
                            fillOpacity={0.78}
                            stroke={colors.waterSoft}
                            strokeOpacity={0.55}
                            strokeWidth={LAND_STROKE_PX}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            vectorEffect="non-scaling-stroke"
                          />
                          {geometry.lines.map((line) => (
                            <Thread
                              key={line.waveId}
                              line={line}
                              draw={
                                !reduced &&
                                line.ownedByMe &&
                                drawingIds.includes(line.waveId)
                              }
                              reduced={reduced}
                            />
                          ))}
                        </G>
                      </Svg>
                    {/*
                      Pins stay on an Animated View (same pan/zoom maths) with
                      invScale so chrome stays screen-fixed.
                    */}
                    <Animated.View
                      style={[
                        styles.stage,
                        {
                          width: map.width,
                          height: map.height,
                          transformOrigin: "0 0",
                          transform: [{ translateX }, { translateY }, { scale }],
                        },
                      ]}
                      pointerEvents="none"
                    >
                      {geometry.clusters.map((cluster) => {
                        const approximate = cluster.members.every((m) => m.approximate);
                        const hit = CLUSTER_SCREEN_PX;
                        return (
                          <Animated.View
                            key={cluster.id}
                            pointerEvents="none"
                            style={[
                              styles.hit,
                              {
                                left: cluster.point.x - MARKER_HIT_R,
                                top: cluster.point.y - MARKER_HIT_R,
                                width: hit,
                                height: hit,
                                transform: [{ scale: invScale }],
                              },
                            ]}
                          >
                            <ClusterPin count={cluster.count} approximate={approximate} />
                          </Animated.View>
                        );
                      })}
                    </Animated.View>
                  </Animated.View>
                </TapGestureHandler>
              </Animated.View>
            </PanGestureHandler>
          </Animated.View>
        </PinchGestureHandler>
      ) : null}

      <Modal
        visible={Boolean(clusterList)}
        transparent
        animationType="fade"
        onRequestClose={() => setClusterList(null)}
      >
        <Pressable style={styles.listScrim} onPress={() => setClusterList(null)}>
          <Pressable style={styles.listCard} onPress={(e) => e.stopPropagation()}>
            <View style={styles.listHandle} accessibilityLabel="Wave list" />
            <Text style={styles.listTitle}>
              {clusterList ? `${clusterList.count} Waves here` : ""}
            </Text>
            {clusterList?.members.map((m) => {
              const wave = waves.find((w) => w.id === m.waveId);
              const side = wave ? (m.side === "mine" ? wave.mine : wave.theirs) : null;
              const sideRipple =
                wave && m.side === "mine"
                  ? ripples.find((r) => r.photoId === wave.mine.photoId) ?? null
                  : null;
              const approx = side
                ? sideApproximate(side, sideRipple?.captureCountrySource)
                : Boolean(m.approximate);
              const place = waveListPlace({
                countryCode: side?.countryCode,
                countrySource: side ? sideSource(side, sideRipple?.captureCountrySource) : null,
                approximate: approx,
              });
              const when = waveListWhen(side?.takenAt ?? wave?.formedAt);
              const ripple = wave
                ? ripples.find((r) => r.photoId === wave.mine.photoId) ?? null
                : null;
              // Sample fixtures carry emotion/theme on the photo id when no ripple.
              let sampleEmotion: string | null = null;
              let sampleTopic: string | null = null;
              if (wave && process.env.EXPO_PUBLIC_TEST_PHOTOS === "1") {
                // eslint-disable-next-line @typescript-eslint/no-require-imports
                const { TEST_PHOTO_META } = require("../assets/test-photos/fixtures") as {
                  TEST_PHOTO_META: readonly { id: string; theme: string; emotion: string }[];
                };
                const meta =
                  TEST_PHOTO_META.find((row) => row.id === (side?.photoId ?? wave.mine.photoId)) ??
                  null;
                sampleEmotion = meta?.emotion ?? null;
                sampleTopic = meta?.theme ?? null;
              }
              // Other side: server emotion/theme on the WaveSide. Own side: local
              // ledger. Never use music vibe as the Feeling chip.
              const emotion =
                m.side === "theirs"
                  ? (side?.emotion ?? sampleEmotion)
                  : (ripple?.emotion ?? side?.emotion ?? sampleEmotion);
              const topic =
                m.side === "theirs"
                  ? (side?.theme ?? sampleTopic)
                  : (ripple?.topic ?? ripple?.theme ?? side?.theme ?? sampleTopic);
              return (
                <Pressable
                  key={`${m.waveId}-${m.side}`}
                  style={styles.listRow}
                  onPress={() => {
                    setClusterList(null);
                    onOpenWave(m.waveId);
                  }}
                >
                  <View style={styles.listPair}>
                    <View style={styles.listThumb}>
                      {wave ? (
                        <Photo
                          uri={wave.mine.uri}
                          ownPhotoId={wave.mine.uri ? undefined : wave.mine.photoId}
                          blurIn
                          style={styles.listThumbImg}
                          accessibilityLabel="Your photo"
                        />
                      ) : (
                        <View style={styles.listThumbEmpty} />
                      )}
                    </View>
                    <View style={styles.listThumb}>
                      {wave ? (
                        <Photo
                          uri={wave.theirs.uri}
                          ownPhotoId={wave.theirs.uri ? undefined : wave.theirs.photoId}
                          blurIn
                          style={styles.listThumbImg}
                          accessibilityLabel="Their photo"
                        />
                      ) : (
                        <View style={styles.listThumbEmpty} />
                      )}
                    </View>
                  </View>
                  <View style={styles.listMeta}>
                    <Text style={styles.listRowText} numberOfLines={1}>
                      {place}
                      {approx ? " · approx." : ""}
                    </Text>
                    <PhotoMetaChip
                      emotion={emotion}
                      topic={topic}
                      style={styles.listChip}
                    />
                    {when ? (
                      <Text style={styles.listRowSub} numberOfLines={1}>
                        {when}
                      </Text>
                    ) : null}
                  </View>
                </Pressable>
              );
            })}
            <Pressable style={styles.listClose} onPress={() => setClusterList(null)}>
              <Text style={styles.listCloseText}>Close</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </GestureHandlerRootView>
  );
});

function ClusterPin({
  count,
  approximate = false,
}: {
  count: number;
  approximate?: boolean;
}) {
  const pin = (PIN_OUTER_R + PIN_STROKE) * 2;
  return (
    <>
      <View
        style={[
          styles.pin,
          approximate ? styles.pinApprox : null,
          {
            width: pin,
            height: pin,
            borderRadius: pin / 2,
            borderWidth: PIN_STROKE,
          },
        ]}
      >
        {approximate ? null : (
          <View
            style={{
              width: PIN_CORE_R * 2,
              height: PIN_CORE_R * 2,
              borderRadius: PIN_CORE_R,
              backgroundColor: colors.waterMid,
            }}
          />
        )}
      </View>
      {count > 1 ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{count > 9 ? "9+" : String(count)}</Text>
        </View>
      ) : null}
    </>
  );
}

function Thread({
  line,
  draw,
  reduced,
}: {
  line: MapLine;
  draw: boolean;
  reduced: boolean;
}) {
  const length = useMemo(() => pathLength(line.points), [line.points]);
  const [offset, setOffset] = useState(draw && !reduced ? length : 0);

  useEffect(() => {
    if (!draw || reduced) {
      setOffset(0);
      return;
    }
    setOffset(length);
    const started = Date.now();
    const duration = motion.reveal * 2.2;
    let frame = 0;
    const tick = () => {
      const t = Math.min(1, (Date.now() - started) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setOffset(length * (1 - eased));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [draw, reduced, length, line.waveId]);

  const dashProps =
    draw && offset > 0.5
      ? { strokeDasharray: `${length}`, strokeDashoffset: offset }
      : {};

  return (
    <G>
      <Path
        d={line.d}
        fill="none"
        stroke={line.ownedByMe ? colors.waveMineLine : colors.waveOtherLine}
        strokeOpacity={0.001}
        strokeWidth={LINE_TOUCH_SCREEN}
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
      <Circle
        cx={line.tip.x}
        cy={line.tip.y}
        r={MIDPOINT_HIT_SCREEN}
        fill={line.ownedByMe ? colors.waveMineLine : colors.waveOtherLine}
        fillOpacity={0.001}
      />
      <Path
        d={line.d}
        fill="none"
        stroke={line.ownedByMe ? colors.waveMineLine : colors.waveOtherLine}
        strokeOpacity={0.78}
        strokeWidth={THREAD_STROKE_PX}
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
        {...dashProps}
      />
    </G>
  );
}

function pathLength(points: Point[]): number {
  let total = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i]!;
    const b = points[i + 1]!;
    total += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return Math.max(total, 1);
}

const styles = StyleSheet.create({
  fill: { flex: 1, alignSelf: "stretch", backgroundColor: colors.background, overflow: "hidden" },
  stage: {},
  hit: {
    position: "absolute",
    alignItems: "center",
    justifyContent: "center",
  },
  pin: {
    backgroundColor: colors.white,
    borderColor: colors.waterMid,
    alignItems: "center",
    justifyContent: "center",
    opacity: 0.95,
  },
  /** Hollow / dashed look for profile-fallback (approximate) pins. */
  pinApprox: {
    backgroundColor: "transparent",
    borderStyle: "dashed",
    opacity: 0.85,
  },
  badge: {
    position: "absolute",
    top: 2,
    right: 2,
    minWidth: BADGE_SIZE,
    height: BADGE_SIZE,
    borderRadius: BADGE_R,
    backgroundColor: colors.waterMid,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
    borderWidth: 2,
    borderColor: colors.white,
  },
  badgeText: {
    ...typeStyle.label,
    fontSize: 13,
    lineHeight: 16,
    color: colors.white,
    fontWeight: "700",
  },
  listScrim: {
    flex: 1,
    backgroundColor: "rgba(15, 30, 40, 0.45)",
    justifyContent: "flex-end",
  },
  listCard: {
    backgroundColor: colors.white,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    paddingBottom: space.xl,
    gap: space.sm,
  },
  listHandle: {
    alignSelf: "center",
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.line,
    marginBottom: space.md,
  },
  listTitle: {
    ...typeStyle.heading,
    color: colors.slate,
    marginBottom: space.xs,
  },
  listRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    paddingVertical: space.md,
    minHeight: LIST_THUMB + space.md * 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(63,74,75,0.15)",
  },
  listPair: {
    flexDirection: "row",
    gap: 6,
  },
  listThumb: {
    width: LIST_THUMB,
    height: LIST_THUMB,
    borderRadius: 8,
    overflow: "hidden",
    backgroundColor: "rgba(63,74,75,0.08)",
  },
  listThumbImg: { width: LIST_THUMB, height: LIST_THUMB },
  listThumbEmpty: { flex: 1, backgroundColor: colors.waterMuted, opacity: 0.35 },
  listMeta: { flex: 1, gap: 2, justifyContent: "center", minWidth: 0 },
  listChip: { alignItems: "flex-start", marginTop: 1, marginBottom: 1 },
  listRowText: {
    ...typeStyle.body,
    color: colors.slate,
  },
  listRowSub: {
    ...typeStyle.label,
    color: colors.waterMuted,
  },
  listClose: {
    marginTop: space.md,
    alignItems: "center",
    paddingVertical: space.md,
  },
  listCloseText: {
    ...typeStyle.button,
    color: colors.waterMid,
  },
});
