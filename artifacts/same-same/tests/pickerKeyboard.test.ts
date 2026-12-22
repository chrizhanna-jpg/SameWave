/**
 * Opening Feeling / Topic from a collapsed value must dismiss the keyboard
 * and must not auto-focus the search field (that would pop the keyboard back).
 * Topic Something else must not be collapsed by a stale search-field blur.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");

function slicePressableOpen(src: string, label: string): string {
  const marker = src.indexOf(label);
  assert.ok(marker >= 0, `missing ${label}`);
  // Walk back to the nearest onPress for the collapsed chip.
  const press = src.lastIndexOf("onPress={() => {", marker);
  assert.ok(press >= 0, `missing onPress before ${label}`);
  return src.slice(press, marker);
}

test("TypeAheadPicker (Feeling) dismisses keyboard on open without auto-focus", () => {
  const src = readFileSync(path.join(root, "components/TypeAheadPicker.tsx"), "utf8");
  const open = slicePressableOpen(src, "Tap to change.");
  assert.match(open, /Keyboard\.dismiss\(\)/);
  assert.match(open, /wantFocus\.current\s*=\s*false/);
  assert.doesNotMatch(open, /wantFocus\.current\s*=\s*true/);
  // EmotionPicker is the Feeling entry — still shared TypeAheadPicker.
  const emotion = readFileSync(path.join(root, "components/EmotionPicker.tsx"), "utf8");
  assert.match(emotion, /TypeAheadPicker/);
  assert.match(emotion, /placeholder="Type how it feels…"/);
  assert.match(emotion, /searchAccessibilityLabel="Type how it feels…"/);
  assert.doesNotMatch(emotion, /placeholder="This feels…"/);
});

test("TopicPicker dismisses keyboard on open without auto-focus", () => {
  const src = readFileSync(path.join(root, "components/TopicPicker.tsx"), "utf8");
  const open = slicePressableOpen(src, "Tap to change.");
  assert.match(open, /Keyboard\.dismiss\(\)/);
  assert.match(open, /wantFocus\.current\s*=\s*false/);
  assert.doesNotMatch(open, /wantFocus\.current\s*=\s*true/);
});

test("TopicPicker blur collapse reads customModeRef so Something else stays open", () => {
  const src = readFileSync(path.join(root, "components/TopicPicker.tsx"), "utf8");
  assert.match(src, /customModeRef/);
  assert.match(src, /customModeRef\.current\s*=\s*customMode/);
  assert.match(src, /if\s*\(\s*!customModeRef\.current\s*\)\s*collapse\(\)/);
  // Stale `if (!customMode) collapse()` must not remain on the search blur path.
  const blurIdx = src.indexOf("onBlur={() => {\n            setFocused(false);\n            onSearchFocusChange?.(false)");
  assert.ok(blurIdx >= 0, "search-field onBlur");
  const blurBlock = src.slice(blurIdx, blurIdx + 700);
  assert.match(blurBlock, /customModeRef\.current/);
  assert.doesNotMatch(blurBlock, /if\s*\(\s*!customMode\s*\)\s*collapse\(\)/);
  // Something else pick sets the ref before state so a same-turn blur is safe.
  assert.match(src, /customModeRef\.current\s*=\s*true;\s*setCustomMode\(true\)/);
});

test("TypeAheadList always uses keyboardShouldPersistTaps for Feeling short lists", () => {
  const src = readFileSync(path.join(root, "components/TypeAheadList.tsx"), "utf8");
  assert.match(src, /keyboardShouldPersistTaps="handled"/);
  // No plain View list branch that drops persist-taps for short Feeling results.
  assert.doesNotMatch(
    src,
    /return\s*\(\s*<View\s+style=\{styles\.list\}\s+accessibilityRole="list">/,
  );
});

test("Feeling list arms type-ahead fit on typing so it sits above the keyboard", () => {
  const picker = readFileSync(path.join(root, "components/TypeAheadPicker.tsx"), "utf8");
  // List still waits for typing, but focus alone arms keyboard scroll.
  assert.match(picker, /searching\s*=\s*fieldOpen\s*&&\s*trimmed\.length\s*>\s*0/);
  assert.match(picker, /active:\s*focused\s*\|\|\s*searching/);
  assert.match(picker, /useTypeAheadFit\(/);
  // Typing / focus re-measures so the panel scrolls above an already-up keyboard.
  assert.match(picker, /setTimeout\(\(\)\s*=>\s*recompute\(\)/);
  assert.match(picker, /onChangeText=\{\(text\)\s*=>\s*\{/);
  // Open-from-idle still dismisses keyboard (both behaviours required).
  const open = slicePressableOpen(picker, "Tap to change.");
  assert.match(open, /Keyboard\.dismiss\(\)/);
  assert.match(open, /wantFocus\.current\s*=\s*false/);

  const fit = readFileSync(path.join(root, "hooks/useTypeAheadFit.ts"), "utf8");
  assert.match(fit, /layoutKey/);
  assert.match(fit, /options\.layoutKey/);
  assert.match(fit, /scrollTo/);
  assert.match(fit, /keyboardHeight/);
  assert.match(fit, /typeAheadVisibleBottom/);
  // Second pass after the list mounts under an open keyboard.
  assert.match(fit, /delay \+ 120/);
});

test("Topic selected chip uses the same green waterPale fill as Feeling", () => {
  const topic = readFileSync(path.join(root, "components/TopicPicker.tsx"), "utf8");
  const feeling = readFileSync(path.join(root, "components/TypeAheadPicker.tsx"), "utf8");
  // Collapsed selected state must render the chosen Pressable (not the search field).
  assert.match(topic, /if \(selected && selectedLabel && \(!open \|\| locked\) && !customMode\)/);
  assert.match(topic, /style=\{styles\.chosen\}/);
  assert.match(topic, /accessibilityState=\{\{\s*selected:\s*true\s*\}\}/);
  // Green / pale-moss selected fill — regression: Something else rewrite left this white.
  const topicChosen = topic.slice(topic.indexOf("chosen: {"), topic.indexOf("chosenLabel:"));
  assert.match(topicChosen, /backgroundColor:\s*colors\.waterPale/);
  assert.doesNotMatch(topicChosen, /backgroundColor:\s*colors\.white/);
  const feelingChosen = feeling.slice(feeling.indexOf("chosen: {"), feeling.indexOf("chosenDisabled:"));
  assert.match(feelingChosen, /backgroundColor:\s*colors\.waterPale/);
  // Pick still collapses so the green chip is what the user sees.
  assert.match(topic, /onChange\(id\);\s*collapse\(\)/);
});

test("Only Something else row is accent-tinted; Feeling/official rows stay plain", () => {
  const list = readFileSync(path.join(root, "components/TypeAheadList.tsx"), "utf8");
  const topic = readFileSync(path.join(root, "components/TopicPicker.tsx"), "utf8");
  const feeling = readFileSync(path.join(root, "components/TypeAheadPicker.tsx"), "utf8");
  const song = readFileSync(path.join(root, "components/SongPicker.tsx"), "utf8");
  // Default rows are not sage-filled — only accentId / rowAccent.
  const rowBlock = list.slice(list.indexOf("row: {"), list.indexOf("rowOn:"));
  assert.doesNotMatch(rowBlock, /backgroundColor:\s*colors\.softAccent/);
  assert.match(list, /rowAccent:[\s\S]*backgroundColor:\s*colors\.softAccent/);
  assert.match(list, /accentId/);
  // Topic list paints Something else only.
  assert.match(topic, /accentId=\{SOMETHING_ELSE_ID\}/);
  // Feeling type-ahead does not pass accentId (no special last row).
  assert.doesNotMatch(feeling, /accentId/);
  // Song list was not bulk-recolored.
  assert.doesNotMatch(song, /backgroundColor:\s*colors\.softAccent/);
});

test("Topic list stays closed on focus with empty query (no typing)", () => {
  const src = readFileSync(path.join(root, "components/TopicPicker.tsx"), "utf8");
  assert.match(
    src,
    /searching\s*=\s*!locked\s*&&\s*open\s*&&\s*!customMode\s*&&\s*trimmedQuery\.length\s*>\s*0/,
  );
  assert.match(src, /const trimmedQuery = query\.trim\(\)/);
  // Empty-focus must not call the popular browse path that hung Kitchen light…
  assert.doesNotMatch(src, /filterTopics\("",\s*presetSlots\)/);
  // Blur still collapses the field (list closes as intended).
  assert.match(src, /if\s*\(\s*!customModeRef\.current\s*\)\s*collapse\(\)/);
  // Something else remains last when the list is open (typing) — not the hang itself.
  assert.match(src, /typeAheadFilterLimit\(maxRows,\s*SUGGESTION_LIMIT\)/);
  assert.match(src, /filterTopics\(trimmedQuery,\s*presetSlots\)/);
  assert.match(src, /SOMETHING_ELSE_ID/);
  assert.match(src, /SOMETHING_ELSE_LABEL/);
  assert.match(
    src,
    /rows\.map\(\(t\) => \(\{\s*id:\s*t\.id,\s*label:\s*t\.label\s*\}\)\)[\s\S]*SOMETHING_ELSE_ID/,
  );
  // Something else pick still opens custom mode (works fine).
  assert.match(src, /id === SOMETHING_ELSE_ID/);
  assert.match(src, /customModeRef\.current\s*=\s*true;\s*setCustomMode\(true\)/);
});
