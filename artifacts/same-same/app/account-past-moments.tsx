import { useFocusEffect } from "expo-router";
import { useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert, Pressable, StyleSheet, View } from "react-native";

import { accountListStyles as styles } from "@/components/account/styles";
import { Button } from "@/components/Button";
import { Frost } from "@/components/Frost";
import { Header } from "@/components/Header";
import { Photo } from "@/components/Photo";
import { Screen } from "@/components/Screen";
import { Txt } from "@/components/Txt";
import { buildAccountRippleOffers, buildUploadMomentRows } from "@/core/accountLists";
import { errorKind } from "@/backend/types";
import { sceneFor } from "@/data/scenes";
import { PAST_MOMENTS_EMPTY, type PastMoment } from "@/core/pastMoments";
import {
  PAST_MOMENTS_REMOVE_HINT,
  REMOVE_UPLOAD_CONFIRM_BODY,
  REMOVE_UPLOAD_CONFIRM_CANCEL,
  REMOVE_UPLOAD_CONFIRM_CONFIRM,
  REMOVE_UPLOAD_CONFIRM_TITLE,
} from "@/core/removeUpload";
import { useAppState } from "@/state/AppState";
import { useSession } from "@/state/session";

export default function AccountPastMomentsScreen() {
  const router = useRouter();
  const { accountId } = useSession();
  const {
    backend,
    ensureRippleForMatch,
    history,
    offers,
    removeUpload,
    waves,
  } = useAppState();
  const accountIdRef = useRef(accountId);
  accountIdRef.current = accountId;
  const [busyId, setBusyId] = useState<string | null>(null);
  const [pastMoments, setPastMoments] = useState<PastMoment[] | null>(null);
  const [pastMomentsError, setPastMomentsError] = useState(false);

  const pendingOffers = useMemo(
    () => buildAccountRippleOffers(offers, waves),
    [offers, waves],
  );
  const pendingOfferPhotoIds = useMemo(
    () => new Set(pendingOffers.map((o) => o.myPhotoId)),
    [pendingOffers],
  );

  const rows = useMemo(
    () =>
      buildUploadMomentRows({
        pastMoments,
        pastMomentsError,
        history,
        waves,
        offers,
        pendingOfferPhotoIds,
      }),
    [pastMoments, pastMomentsError, history, waves, offers, pendingOfferPhotoIds],
  );

  const refreshPastMoments = useCallback(async () => {
    const forAccount = accountIdRef.current;
    if (!forAccount) return;
    try {
      const list = await backend.listPastMoments();
      if (accountIdRef.current !== forAccount) return;
      setPastMoments(list);
      setPastMomentsError(false);
    } catch {
      if (accountIdRef.current !== forAccount) return;
      setPastMoments(null);
      setPastMomentsError(true);
    }
  }, [backend]);

  useEffect(() => {
    setPastMoments(null);
    setPastMomentsError(false);
    if (accountId) void refreshPastMoments();
  }, [accountId, refreshPastMoments]);

  useFocusEffect(
    useCallback(() => {
      void refreshPastMoments();
    }, [refreshPastMoments]),
  );

  const onMatchAgain = (moment: PastMoment) => {
    if (busyId) return;
    setBusyId(moment.id);
    void (async () => {
      try {
        const reactivated = await backend.reactivatePhoto(moment.id);
        ensureRippleForMatch({
          photoId: reactivated.id,
          sentAt: moment.createdAt,
          theme: reactivated.theme || moment.theme,
          tags: reactivated.tags.length ? reactivated.tags : moment.tags,
          subjects: reactivated.subjects.length ? reactivated.subjects : moment.subjects,
          emotion: moment.emotion,
          musicGenre: reactivated.musicGenre ?? moment.musicGenre,
        });
        router.push({
          pathname: "/match",
          params: { photoId: reactivated.id },
        });
      } catch (error) {
        Alert.alert(
          "Couldn't open Match",
          errorKind(error) === "unreachable"
            ? "Can't reach SameWave right now. Try again in a moment."
            : "Try again in a moment.",
        );
      } finally {
        setBusyId(null);
      }
    })();
  };

  const onRemoveUpload = (photoId: string) => {
    Alert.alert(REMOVE_UPLOAD_CONFIRM_TITLE, REMOVE_UPLOAD_CONFIRM_BODY, [
      { text: REMOVE_UPLOAD_CONFIRM_CANCEL, style: "cancel" },
      {
        text: REMOVE_UPLOAD_CONFIRM_CONFIRM,
        style: "destructive",
        onPress: () => {
          setBusyId(photoId);
          void removeUpload(photoId)
            .then(() => {
              setPastMoments((prev) => (prev ? prev.filter((m) => m.id !== photoId) : prev));
            })
            .catch(() => {
              Alert.alert(
                "Couldn't remove upload",
                "Try again in a moment. If it already vanished from the list, it may already be removed.",
              );
            })
            .finally(() => setBusyId(null));
        },
      },
    ]);
  };

  return (
    <Screen scroll scene={sceneFor.account}>
      <Header />
      <Txt tone="secondary" style={styles.hint}>
        {PAST_MOMENTS_REMOVE_HINT}
      </Txt>
      <Frost kind="card" style={styles.card} contentStyle={styles.cardPad}>
        <Txt variant="title">Past moments</Txt>
        <Txt tone="secondary" style={styles.hint}>
          Uploads only — outgoing Ripples live under Ripples you sent on Account.
        </Txt>
        {pastMoments === null && !pastMomentsError && rows.length === 0 ? (
          <Txt tone="secondary" style={styles.empty}>
            …
          </Txt>
        ) : rows.length === 0 ? (
          <Txt tone="secondary" style={styles.empty}>
            {PAST_MOMENTS_EMPTY}
          </Txt>
        ) : (
          <View style={styles.pairList}>
            {rows.map((row) => (
              <View key={row.photoId} style={styles.pairRow}>
                <Pressable
                  onPress={() => {
                    if (row.moment) {
                      onMatchAgain(row.moment);
                      return;
                    }
                    onMatchAgain({
                      id: row.photoId,
                      createdAt: row.sentAt ?? new Date().toISOString(),
                      theme: null,
                      tags: [],
                      subjects: [],
                      emotion: null,
                      musicGenre: null,
                      expiresAt: null,
                      expired: false,
                      echoAttached: false,
                      waveId: null,
                    });
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="Past moment upload. Tap to Match again."
                  style={styles.pairThumbsWrap}
                >
                  <Photo
                    uri={row.uri}
                    ownPhotoId={row.photoId}
                    style={styles.pairThumb}
                  />
                  {busyId === row.photoId ? (
                    <View style={styles.pairBusy}>
                      <Txt variant="quiet" tone="primary">
                        …
                      </Txt>
                    </View>
                  ) : null}
                </Pressable>
                <View style={styles.pairActions}>
                  <Button
                    kind="quiet"
                    label="Match again"
                    onPress={() => {
                      if (row.moment) onMatchAgain(row.moment);
                      else
                        onMatchAgain({
                          id: row.photoId,
                          createdAt: row.sentAt ?? new Date().toISOString(),
                          theme: null,
                          tags: [],
                          subjects: [],
                          emotion: null,
                          musicGenre: null,
                          expiresAt: null,
                          expired: false,
                          echoAttached: false,
                          waveId: null,
                        });
                    }}
                  />
                  <Button
                    kind="quiet"
                    label="Remove upload"
                    onPress={() => onRemoveUpload(row.photoId)}
                  />
                </View>
              </View>
            ))}
          </View>
        )}
      </Frost>
    </Screen>
  );
}