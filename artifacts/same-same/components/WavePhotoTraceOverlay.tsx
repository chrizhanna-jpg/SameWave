/**
 * Preview / __DEV__ only: last wave-photo-trace events while reviewing a Wave.
 * Production / store builds compile this out via wavePhotoTraceEnabled().
 */
import React, { useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { Txt } from "@/components/Txt";
import {
  clearWavePhotoTrace,
  getWavePhotoTraceEvents,
  subscribeWavePhotoTrace,
  wavePhotoTraceEnabled,
  type WavePhotoTraceEvent,
} from "@/core/wavePhotoTrace";
import { colors, radius, space } from "@/theme";

export function WavePhotoTraceOverlay() {
  const [open, setOpen] = useState(false);
  const [events, setEvents] = useState<readonly WavePhotoTraceEvent[]>(() =>
    wavePhotoTraceEnabled() ? getWavePhotoTraceEvents() : [],
  );

  useEffect(() => {
    if (!wavePhotoTraceEnabled()) return;
    setEvents(getWavePhotoTraceEvents());
    // Subscriber is also deferred in wavePhotoTrace.notifyListeners (queueMicrotask).
    return subscribeWavePhotoTrace(() => {
      setEvents([...getWavePhotoTraceEvents()]);
    });
  }, []);

  if (!wavePhotoTraceEnabled()) return null;

  const latest = events[events.length - 1];

  return (
    <View style={styles.wrap} pointerEvents="box-none">
      <Pressable
        onPress={() => setOpen((v) => !v)}
        style={styles.chip}
        accessibilityRole="button"
        accessibilityLabel="Wave photo trace"
      >
        <Txt style={styles.chipText} numberOfLines={1}>
          photo-trace {latest?.rejected ? "REJECT" : "on"}
        </Txt>
      </Pressable>
      {open ? (
        <View style={styles.panel} accessibilityLabel="Wave photo trace log">
          <View style={styles.panelHead}>
            <Txt style={styles.panelTitle}>Wave photo trace</Txt>
            <Pressable onPress={() => clearWavePhotoTrace()} accessibilityRole="button">
              <Txt style={styles.clear}>Clear</Txt>
            </Pressable>
          </View>
          <Txt style={styles.hint}>Watch Metro for [wave-photo-trace] too.</Txt>
          {[...events].slice(-8).reverse().map((event, index) => (
            <Txt key={`${event.at}-${index}`} style={styles.line} numberOfLines={3}>
              {event.rejected ? "✕ " : "· "}
              {event.source}
              {event.minePhotoId ? ` id=${event.minePhotoId.slice(0, 8)}` : ""}
              {event.detail ? ` ${event.detail}` : ""}
            </Txt>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: "absolute",
    left: space.sm,
    right: space.sm,
    bottom: space.lg,
    zIndex: 50,
  },
  chip: {
    alignSelf: "flex-start",
    backgroundColor: "rgba(0,0,0,0.55)",
    paddingHorizontal: space.sm,
    paddingVertical: 6,
    borderRadius: radius.sm,
  },
  chipText: {
    color: colors.white,
    fontSize: 11,
  },
  panel: {
    marginTop: space.sm,
    backgroundColor: "rgba(0,0,0,0.78)",
    borderRadius: radius.md,
    padding: space.sm,
    maxHeight: 220,
  },
  panelHead: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  panelTitle: {
    color: colors.white,
    fontSize: 12,
  },
  clear: {
    color: colors.softAccent,
    fontSize: 12,
  },
  hint: {
    color: "rgba(255,255,255,0.65)",
    fontSize: 10,
    marginBottom: 6,
  },
  line: {
    color: colors.white,
    fontSize: 10,
    marginBottom: 3,
  },
});
