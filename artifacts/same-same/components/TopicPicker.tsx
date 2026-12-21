import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Keyboard,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from "react-native";

import { TypeAheadList } from "@/components/TypeAheadList";
import { Txt } from "@/components/Txt";
import type { ScreenScroll } from "@/components/Screen";
import {
  BUILD_85_AUTOCOMPLETE_MARKER,
  typeAheadFilterLimit,
  typeAheadListHeight,
} from "@/core/typeAheadFit";
import { useTypeAheadFit } from "@/hooks/useTypeAheadFit";
import {
  SOMETHING_ELSE_ID,
  SOMETHING_ELSE_LABEL,
  SUGGESTION_LIMIT,
  encodeTopicSuggestion,
  filterTopics,
  isTopicSuggestion,
  topicDisplayLabel,
  topicFor,
} from "@/data/topics";
import { colors, font, radius, space, type } from "@/theme";

void BUILD_85_AUTOCOMPLETE_MARKER;

interface Props {
  value: string | null;
  onChange: (topicId: string | null) => void;
  /** Fired when the search field gains or loses focus (keyboard layout). */
  onSearchFocusChange?: (focused: boolean) => void;
  /** When true, keep the list closed (e.g. while uploading). */
  locked?: boolean;
  scrollRef?: React.MutableRefObject<ScreenScroll | null>;
  scrollYRef?: React.MutableRefObject<number>;
}

type FocusableInput = { focus?: () => void };
type MeasurableHost = {
  measureInWindow?: (cb: (x: number, y: number, w: number, h: number) => void) => void;
};

/**
 * Type-ahead Topic picker with official presets plus a last-row
 * "Something else" that expands in place into a free-text field.
 *
 * Stuck-open hang (Chris): focus alone used to set `open` and run empty-query
 * browse (Kitchen light, Front step, …). Something else is always appended when
 * the list is legitimately open, so `matches.length > 0` stayed true and the
 * long official list hung — even when Something else itself was below the fold
 * and unseen. Something else is fine; the hang is empty-focus browse.
 *
 * Fix: `searching` requires a non-empty trimmed query. Focus alone shows no
 * list; blur still collapses. Something else remains last when typing.
 */
export function TopicPicker({
  value,
  onChange,
  onSearchFocusChange,
  locked = false,
  scrollRef,
  scrollYRef,
}: Props) {
  const selectedLabel = topicDisplayLabel(value);
  const selected = Boolean(value && selectedLabel);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [focused, setFocused] = useState(false);
  const [customMode, setCustomMode] = useState(false);
  const [customText, setCustomText] = useState("");
  const fieldRef = useRef<MeasurableHost | null>(null);
  const inputRef = useRef<FocusableInput | null>(null);
  const customInputRef = useRef<FocusableInput | null>(null);
  const blurTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wantFocus = useRef(false);
  /** Blur timers must read live customMode — the TextInput onBlur closure is stale. */
  const customModeRef = useRef(customMode);
  customModeRef.current = customMode;

  useEffect(() => {
    if (locked) {
      setOpen(false);
      setCustomMode(false);
      customModeRef.current = false;
    }
  }, [locked]);

  useEffect(() => {
    if (!open || locked || customMode || !wantFocus.current) return;
    wantFocus.current = false;
    const t = setTimeout(() => inputRef.current?.focus?.(), 40);
    return () => clearTimeout(t);
  }, [open, locked, customMode]);

  useEffect(() => {
    if (!customMode || locked) return;
    const t = setTimeout(() => customInputRef.current?.focus?.(), 40);
    return () => clearTimeout(t);
  }, [customMode, locked]);

  useEffect(() => {
    return () => {
      if (blurTimer.current) clearTimeout(blurTimer.current);
    };
  }, []);

  // List only while typing — focus alone with an empty query must not hang
  // the dropdown open (Chris: stays open on focus with no typing).
  const trimmedQuery = query.trim();
  const searching = !locked && open && !customMode && trimmedQuery.length > 0;
  // Focus alone must lift the box above the keyboard — do not wait for typing.
  const { maxRows, recompute } = useTypeAheadFit({
    active: focused || searching,
    listActive: searching,
    layoutKey: `${focused ? "1" : "0"}:${trimmedQuery}`,
    scrollRef,
    fieldRef,
    scrollYRef,
  });

  const matches = useMemo(() => {
    if (!searching) return [];
    // Fetch the catalogue cap, not the visible row budget. A collapsed
    // maxRows of 1 used to leave a single leftover topic after "wo"-style
    // prefixes and stay stuck after backspace.
    const presetSlots = Math.max(1, typeAheadFilterLimit(maxRows, SUGGESTION_LIMIT) - 1);
    const rows = filterTopics(trimmedQuery, presetSlots);
    // Something else is always last in the dropdown.
    return [
      ...rows.map((t) => ({ id: t.id, label: t.label })),
      { id: SOMETHING_ELSE_ID, label: SOMETHING_ELSE_LABEL },
    ];
  }, [searching, trimmedQuery, maxRows]);

  const listMaxHeight = typeAheadListHeight(Math.min(matches.length, Math.max(maxRows, 1)));

  const collapse = useCallback(() => {
    setFocused(false);
    setOpen(false);
    setQuery("");
    customModeRef.current = false;
    setCustomMode(false);
    setCustomText("");
    Keyboard.dismiss();
  }, []);

  const commitCustom = useCallback(() => {
    const cleaned = customText.trim().replace(/\s+/g, " ");
    if (!cleaned) return;
    onChange(encodeTopicSuggestion(cleaned));
    collapse();
  }, [collapse, customText, onChange]);

  if (selected && selectedLabel && (!open || locked) && !customMode) {
    return (
      <Pressable
        onPress={() => {
          if (locked) return;
          // Same as Feeling: opening the dropdown clears any other keyboard
          // without immediately re-focusing this search field.
          Keyboard.dismiss();
          wantFocus.current = false;
          customModeRef.current = false;
          setOpen(true);
          setQuery("");
          setCustomMode(false);
        }}
        accessibilityRole="button"
        accessibilityState={{ selected: true }}
        accessibilityLabel={`Topic ${selectedLabel}. Tap to change.`}
        style={styles.chosen}
      >
        <Txt style={styles.chosenLabel} numberOfLines={1}>
          {selectedLabel}
        </Txt>
        {isTopicSuggestion(value) ? (
          <Txt variant="quiet" tone="secondary" style={styles.suggestionHint}>
            Suggestion — awaiting review
          </Txt>
        ) : null}
      </Pressable>
    );
  }

  return (
    <View collapsable={false}>
      {!customMode ? (
        <View
          ref={(node) => {
            fieldRef.current = node;
          }}
          collapsable={false}
        >
        <TextInput
          ref={(node) => {
            inputRef.current = node;
          }}
          value={query}
          onChangeText={(text) => {
            setQuery(text);
            if (!open) setOpen(true);
            if (text.trim().length > 0) {
              setTimeout(() => recompute(), 80);
            }
          }}
          placeholder="Type a topic"
          placeholderTextColor={colors.textQuiet}
          autoCorrect={false}
          autoCapitalize="none"
          editable={!locked}
          style={styles.search}
          accessibilityLabel="Search Topics"
          onFocus={() => {
            if (locked) return;
            if (blurTimer.current) {
              clearTimeout(blurTimer.current);
              blurTimer.current = null;
            }
            // Keep `open` true for typing, but the list stays hidden until
            // trimmedQuery is non-empty (see `searching`).
            setOpen(true);
            setFocused(true);
            onSearchFocusChange?.(true);
            setTimeout(() => recompute(), 180);
          }}
          onBlur={() => {
            setFocused(false);
            onSearchFocusChange?.(false);
            if (blurTimer.current) clearTimeout(blurTimer.current);
            // Delay so a list tap can fire onPick before we collapse.
            // Read customModeRef — stale `customMode` from this closure would
            // collapse Something else right after it opens (search unmount blur).
            blurTimer.current = setTimeout(() => {
              blurTimer.current = null;
              if (!customModeRef.current) collapse();
            }, 180);
          }}
        />
        </View>
      ) : null}

      {customMode ? (
        <View
          ref={(node) => {
            fieldRef.current = node;
          }}
          collapsable={false}
          style={styles.customPanel}
          accessibilityLabel="Something else topic"
        >
          <Txt variant="quiet" tone="secondary" style={styles.customEyebrow}>
            Something else
          </Txt>
          <TextInput
            ref={(node) => {
              customInputRef.current = node;
            }}
            value={customText}
            onChangeText={setCustomText}
            placeholder="Describe your topic…"
            placeholderTextColor={colors.textQuiet}
            autoCorrect
            autoCapitalize="sentences"
            editable={!locked}
            style={styles.customInput}
            accessibilityLabel="Describe your topic"
            onSubmitEditing={commitCustom}
            returnKeyType="done"
            onFocus={() => {
              if (blurTimer.current) {
                clearTimeout(blurTimer.current);
                blurTimer.current = null;
              }
              setFocused(true);
              onSearchFocusChange?.(true);
              setTimeout(() => recompute(), 180);
            }}
            onBlur={() => {
              setFocused(false);
              onSearchFocusChange?.(false);
            }}
          />
          <View style={styles.customActions}>
            <Pressable
              onPress={() => {
                if (blurTimer.current) {
                  clearTimeout(blurTimer.current);
                  blurTimer.current = null;
                }
                customModeRef.current = false;
                setCustomMode(false);
                setCustomText("");
                wantFocus.current = true;
                setOpen(true);
              }}
              accessibilityRole="button"
              accessibilityLabel="Back to topic list"
              style={styles.customAction}
            >
              <Txt tone="secondary">Back</Txt>
            </Pressable>
            <Pressable
              onPress={commitCustom}
              accessibilityRole="button"
              accessibilityLabel="Use this topic"
              style={[styles.customAction, styles.customUse]}
              disabled={!customText.trim()}
            >
              <Txt style={!customText.trim() ? styles.customUseDisabled : undefined}>Use this</Txt>
            </Pressable>
          </View>
        </View>
      ) : searching && matches.length > 0 ? (
        <TypeAheadList
          items={matches}
          selectedId={value && topicFor(value) ? value : null}
          maxHeight={listMaxHeight}
          // Only Something else is tinted — official topic rows stay plain.
          accentId={SOMETHING_ELSE_ID}
          onPick={(id) => {
            if (blurTimer.current) {
              clearTimeout(blurTimer.current);
              blurTimer.current = null;
            }
            if (id === SOMETHING_ELSE_ID) {
              // Set the ref before state so a search-field blur scheduled in
              // this same turn does not collapse the Something else panel.
              customModeRef.current = true;
              setCustomMode(true);
              setOpen(true);
              setCustomText(isTopicSuggestion(value) ? topicDisplayLabel(value) ?? "" : "");
              onSearchFocusChange?.(true);
              return;
            }
            onChange(id);
            collapse();
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  search: {
    ...type.body,
    fontSize: 16,
    lineHeight: 22,
    color: colors.textPrimary,
    backgroundColor: colors.white,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    minHeight: 48,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  // Same selected fill as Feeling (TypeAheadPicker) — pale moss / soft green.
  chosen: {
    flexDirection: "column",
    justifyContent: "center",
    paddingHorizontal: space.md,
    minHeight: 48,
    borderRadius: radius.md,
    backgroundColor: colors.waterPale,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  chosenLabel: {
    fontFamily: font.regular,
    fontSize: 16,
    lineHeight: 22,
    color: colors.textPrimary,
  },
  suggestionHint: {
    marginTop: 2,
  },
  customPanel: {
    marginTop: 0,
    backgroundColor: colors.white,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    padding: space.md,
  },
  customEyebrow: {
    marginBottom: space.sm,
  },
  customInput: {
    ...type.body,
    fontSize: 16,
    lineHeight: 22,
    color: colors.textPrimary,
    backgroundColor: colors.waterPale,
    borderRadius: radius.sm,
    paddingHorizontal: space.md,
    minHeight: 48,
  },
  customActions: {
    marginTop: space.sm,
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: space.md,
  },
  customAction: {
    minHeight: 40,
    paddingHorizontal: space.sm,
    justifyContent: "center",
  },
  customUse: {
    backgroundColor: colors.waterPale,
    borderRadius: radius.sm,
  },
  customUseDisabled: {
    color: colors.textQuiet,
  },
});
