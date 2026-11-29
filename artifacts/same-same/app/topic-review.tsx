/**
 * Maintenance review for Something else topic suggestions.
 *
 * First version: on-device queue (always works in Expo Go / preview). When
 * BACKFILL_ADMIN_TOKEN is available later, the same screen can call
 * /api/catalog/submissions + approve; until then promote/dismiss are local
 * and promoted topics merge into this device's official Topic list.
 */
import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { Button } from "@/components/Button";
import { Frost } from "@/components/Frost";
import { Header } from "@/components/Header";
import { Screen } from "@/components/Screen";
import { Txt } from "@/components/Txt";
import { TOPICS } from "@/data/topics";
import { sceneFor } from "@/data/scenes";
import {
  dismissTopicSuggestion,
  loadTopicSuggestionQueue,
  promoteTopicSuggestion,
  type TopicSuggestionRow,
} from "@/core/topicSuggestions";
import { radius, space } from "@/theme";

function closestOfficial(label: string) {
  const q = label.toLowerCase();
  return (
    TOPICS.find((t) => t.label.toLowerCase() === q) ??
    TOPICS.find((t) => t.label.toLowerCase().includes(q) || q.includes(t.label.toLowerCase())) ??
    null
  );
}

export default function TopicReviewScreen() {
  const router = useRouter();
  const [rows, setRows] = useState<TopicSuggestionRow[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setRows(await loadTopicSuggestionQueue());
  }, []);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  const onPromote = async (row: TopicSuggestionRow) => {
    setBusyId(row.id);
    try {
      await promoteTopicSuggestion(row.id);
      await refresh();
    } finally {
      setBusyId(null);
    }
  };

  const onMerge = async (row: TopicSuggestionRow) => {
    const mergeInto = closestOfficial(row.label);
    if (!mergeInto) {
      await onPromote(row);
      return;
    }
    setBusyId(row.id);
    try {
      await promoteTopicSuggestion(row.id, { mergeInto });
      await refresh();
    } finally {
      setBusyId(null);
    }
  };

  const onLeave = async (row: TopicSuggestionRow) => {
    setBusyId(row.id);
    try {
      await dismissTopicSuggestion(row.id);
      await refresh();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Screen scroll scene={sceneFor.home}>
      <Header onPress={() => router.back()} />
      <Txt variant="title" style={styles.title}>
        Topic suggestions
      </Txt>
      <Txt tone="secondary" style={styles.lead}>
        Free-text Something else entries wait here. Promote one to add it to the
        official Topic list on this device; merge folds it into a close official
        Topic; leave dismisses it. Suggestions never match photos until promoted.
      </Txt>
      <Txt variant="quiet" tone="secondary" style={styles.stub}>
        Preview maintenance flow — server admin catalog approve still needs an
        admin token for fleet-wide promotion.
      </Txt>

      {rows.length === 0 ? (
        <Frost kind="card" style={styles.card} contentStyle={styles.cardPad}>
          <Txt>No suggestions in the queue right now.</Txt>
        </Frost>
      ) : (
        rows.map((row) => {
          const mergeHint = closestOfficial(row.label);
          const busy = busyId === row.id;
          return (
            <Frost key={row.id} kind="card" style={styles.card} contentStyle={styles.cardPad}>
              <Txt style={styles.label}>{row.label}</Txt>
              <Txt variant="quiet" tone="secondary">
                {row.count === 1 ? "1 send" : `${row.count} sends`}
                {mergeHint ? ` · close to “${mergeHint.label}”` : ""}
              </Txt>
              <View style={styles.actions}>
                <Button
                  label="Promote"
                  onPress={() => void onPromote(row)}
                  busy={busy}
                  style={styles.btn}
                />
                <Button
                  kind="soft"
                  label={mergeHint ? `Merge → ${mergeHint.label}` : "Merge"}
                  onPress={() => void onMerge(row)}
                  busy={busy}
                  disabled={!mergeHint}
                  style={styles.btn}
                />
                <Pressable
                  onPress={() => void onLeave(row)}
                  accessibilityRole="button"
                  accessibilityLabel="Leave suggestion"
                  style={styles.leave}
                >
                  <Txt tone="secondary">Leave</Txt>
                </Pressable>
              </View>
            </Frost>
          );
        })
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: {
    paddingHorizontal: space.lg,
    marginBottom: space.sm,
  },
  lead: {
    paddingHorizontal: space.lg,
    marginBottom: space.sm,
  },
  stub: {
    paddingHorizontal: space.lg,
    marginBottom: space.md,
  },
  card: {
    marginHorizontal: space.lg,
    marginBottom: space.md,
  },
  cardPad: {
    padding: space.md,
    gap: space.sm,
  },
  label: {
    fontSize: 18,
  },
  actions: {
    marginTop: space.sm,
    gap: space.sm,
  },
  btn: {
    alignSelf: "stretch",
  },
  leave: {
    minHeight: 40,
    justifyContent: "center",
    alignItems: "center",
    borderRadius: radius.sm,
  },
});
