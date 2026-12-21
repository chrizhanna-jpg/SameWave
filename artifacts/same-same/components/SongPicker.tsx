import React, { useMemo, useRef, useState } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";

import type { ScreenScroll } from "@/components/Screen";
import { Txt } from "@/components/Txt";
import { useTypeAheadFit } from "@/hooks/useTypeAheadFit";
import { clipSourceFor, clipTitleFor, vibeFor } from "@/core/vibes";
import { VIBES, type Vibe } from "@/data/vibes";
import { playClip, stopClip } from "@/device/sound";
import { colors, radius, space, type } from "@/theme";

interface Props {
  value: string | null;
  onChange: (vibeId: string) => void;
  /** Stable seed so the preview clip matches Wave playback for this photo. */
  previewSeed: string;
  /** Fired when the search field gains or loses focus (keyboard layout). */
  onSearchFocusChange?: (focused: boolean) => void;
  scrollRef?: React.MutableRefObject<ScreenScroll | null>;
  scrollYRef?: React.MutableRefObject<number>;
}

function filterVibes(query: string): Vibe[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...VIBES];
  return VIBES.filter((vibe) => {
    const label = vibe.label.toLowerCase();
    const id = vibe.id.toLowerCase();
    if (label.startsWith(q) || label.includes(q) || id.startsWith(q) || id.includes(q)) return true;
    return vibe.clips.some((clip) => decodeURIComponent(clip).toLowerCase().includes(q));
  });
}

function trackTitle(vibe: Vibe, seed: string): string {
  return clipTitleFor(vibe.id, seed) ?? vibe.label;
}

/**
 * Library song picker. Search shortens the mood list live; empty search
 * shows the full scrollable library. Tapping a row selects and previews.
 */
export function SongPicker({
  value,
  onChange,
  previewSeed,
  onSearchFocusChange,
  scrollRef,
  scrollYRef,
}: Props) {
  const selected = vibeFor(value);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(!selected);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);
  const fieldRef = useRef<{
    measureInWindow?: (cb: (x: number, y: number, w: number, h: number) => void) => void;
  } | null>(null);
  const { recompute } = useTypeAheadFit({
    active: focused,
    listActive: false,
    layoutKey: focused ? "song-focus" : "song-idle",
    scrollRef,
    fieldRef,
    scrollYRef,
  });

  const matches = useMemo(() => filterVibes(query), [query]);

  const preview = async (vibeId: string) => {
    const source = clipSourceFor(vibeId, previewSeed);
    if (source == null) return;
    setPlayingId(vibeId);
    await playClip(source, () => setPlayingId((current) => (current === vibeId ? null : current)), {
      onError: () => setPlayingId((current) => (current === vibeId ? null : current)),
    });
  };

  const selectAndPreview = (vibeId: string) => {
    onChange(vibeId);
    setOpen(false);
    setQuery("");
    void preview(vibeId);
  };

  if (selected && !open) {
    return (
      <View
        style={styles.chosen}
        accessibilityLabel={`Song ${selected.label}, ${trackTitle(selected, previewSeed)}`}
      >
        <View style={styles.chosenText}>
          <Txt numberOfLines={1} ellipsizeMode="tail">
            {selected.label}
          </Txt>
          <Txt variant="quiet" tone="secondary" numberOfLines={1} ellipsizeMode="tail">
            {trackTitle(selected, previewSeed)}
          </Txt>
        </View>
        <Pressable
          onPress={() => {
            if (playingId === selected.id) {
              stopClip();
              setPlayingId(null);
            } else {
              void preview(selected.id);
            }
          }}
          accessibilityRole="button"
          accessibilityLabel={playingId === selected.id ? "Stop preview" : "Preview song"}
          style={styles.previewBtn}
        >
          <Txt variant="quiet">{playingId === selected.id ? "Stop" : "Preview"}</Txt>
        </Pressable>
        <Pressable
          onPress={() => {
            setOpen(true);
            setQuery("");
          }}
          accessibilityRole="button"
          accessibilityLabel="Change song"
          style={styles.changeBtn}
        >
          <Txt variant="quiet" tone="secondary">
            Change
          </Txt>
        </Pressable>
      </View>
    );
  }

  return (
    <View>
      <View
        ref={(node) => {
          fieldRef.current = node;
        }}
        collapsable={false}
      >
      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder="Search or browse"
        placeholderTextColor={colors.textQuiet}
        autoCorrect={false}
        autoCapitalize="none"
        style={styles.search}
        accessibilityLabel="Search songs"
        onFocus={() => {
          setFocused(true);
          onSearchFocusChange?.(true);
          setTimeout(() => recompute(), 180);
        }}
        onBlur={() => {
          setFocused(false);
          onSearchFocusChange?.(false);
        }}
      />
      </View>
      <View style={styles.list}>
        {matches.map((vibe) => {
          const on = vibe.id === value;
          return (
            <Pressable
              key={vibe.id}
              onPress={() => selectAndPreview(vibe.id)}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${vibe.label}, ${trackTitle(vibe, previewSeed)}`}
              style={[styles.row, on && styles.rowOn]}
            >
              <View style={styles.rowText}>
                <Txt numberOfLines={1} ellipsizeMode="tail">
                  {vibe.label}
                </Txt>
                <Txt variant="quiet" tone="secondary" numberOfLines={1} ellipsizeMode="tail">
                  {trackTitle(vibe, previewSeed)}
                </Txt>
              </View>
            </Pressable>
          );
        })}
        {matches.length === 0 ? (
          <Txt tone="secondary" style={styles.empty}>
            No song matches that. Try another word.
          </Txt>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  search: {
    ...type.body,
    color: colors.textPrimary,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    height: 48,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  list: { marginTop: space.sm, gap: space.xs },
  row: {
    paddingHorizontal: space.md,
    paddingVertical: space.md,
    borderRadius: radius.md,
  },
  rowOn: { backgroundColor: colors.waterPale },
  rowText: { gap: 2, minWidth: 0 },
  /** Name left · Preview centre · Change right — one row, no second Preview line. */
  chosen: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: space.md,
    paddingVertical: space.md,
    borderRadius: radius.md,
    backgroundColor: colors.waterPale,
    gap: space.sm,
  },
  chosenText: { flex: 1, minWidth: 0, gap: 2 },
  previewBtn: {
    flexShrink: 0,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  changeBtn: {
    flexShrink: 0,
    paddingVertical: space.sm,
    paddingLeft: space.xs,
  },
  empty: { padding: space.md },
});
