import type { RoomSnapshot } from '@bokstavsjakt/protocol';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, View } from 'react-native';

import { ApiError, type ApiErrorCode } from '@/api/errors';
import { callRpc } from '@/api/rpc';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { showToast } from '@/components/Toast';
import { errorMessage, useT } from '@/i18n';
import { googleSearchUrl } from '@/lib/searchLink';
import { useRoom } from '@/stores/room';
import { useTheme } from '@/theme/useTheme';

import { GameHeader } from './GameHeader';
import { LostSubmission } from './LostSubmission';
import { OutcomeFlash } from './OutcomeFlash';
import { ReviewCard, type ReviewGroup } from './ReviewCard';

export interface ValidationProps {
  snapshot: RoomSnapshot;
  clockOffsetMs: number;
  reconnecting?: boolean;
}

type Review =
  | { key: string; groups: ReviewGroup[]; error: null }
  | { key: string; groups: null; error: ApiErrorCode };

const codeOf = (err: unknown): ApiErrorCode => (err instanceof ApiError ? err.code : 'unknown');

/**
 * Validation, one category per screen (docs/design/10, BJ-183): grouped answers from
 * `get_review`, Rapportera switches, one `submit_reviews` on "Klar", the review timer or the
 * host's "Nästa kategori" ("Värden går vidare"), and the done counter from `review_progress`
 * (coalesced, so it may jump). The list is virtualised for 50-player rooms.
 */
export function Validation({ snapshot, clockOffsetMs, reconnecting = false }: ValidationProps) {
  const t = useT();
  const { spacing } = useTheme();
  const round = snapshot.round;
  const roomId = snapshot.room.id;
  const roundId = round?.id ?? '';
  const index = round?.reviewCategoryIndex ?? 0;
  const categories = round?.categories ?? [];
  const category = categories[index]?.name ?? '';
  const language = snapshot.room.settings.language;
  const screenKey = `${roundId}:${index}`;
  const hostMode = snapshot.room.settings.reviewTimer === 0;
  const isHost = snapshot.me.isHost;

  const [review, setReview] = useState<Review | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [reported, setReported] = useState<{ key: string; groups: ReadonlySet<string> }>({
    key: screenKey,
    groups: new Set(),
  });
  const [done, setDone] = useState<{ key: string; count: number } | null>(null);
  const [sending, setSending] = useState(false);
  const [advancing, setAdvancing] = useState(false);
  const canOverride = isHost && snapshot.room.settings.hostOverride;
  const [decisions, setDecisions] = useState<{
    key: string;
    map: ReadonlyMap<string, boolean | null>;
  }>({ key: screenKey, map: new Map() });

  useEffect(() => {
    if (!roundId) return;
    let alive = true;
    callRpc('get_review', { roomId, roundId, categoryIndex: index }).then(
      (res) => {
        if (alive) setReview({ key: screenKey, groups: res.groups, error: null });
      },
      (err: unknown) => {
        if (alive) setReview({ key: screenKey, groups: null, error: codeOf(err) });
      },
    );
    return () => {
      alive = false;
    };
  }, [roomId, roundId, index, screenKey, attempt]);

  const current = review?.key === screenKey ? review : null;
  const myReports = useMemo(
    () => (reported.key === screenKey ? reported.groups : new Set<string>()),
    [reported, screenKey],
  );
  const iAmDone = snapshot.me.reviewDoneForCurrent || done?.key === screenKey;
  const doneCount = Math.max(round?.reviewDoneCount ?? 0, done?.key === screenKey ? done.count : 0);
  const eligible = round?.eligibleReviewers ?? 0;

  const players = useMemo(
    () => new Map(snapshot.players.map((p) => [p.userId, p])),
    [snapshot.players],
  );
  const flip = useCallback(
    (groupKey: string, on: boolean) =>
      setReported((prev) => {
        const groups = new Set(prev.key === screenKey ? prev.groups : []);
        if (on) groups.add(groupKey);
        else groups.delete(groupKey);
        return { key: screenKey, groups };
      }),
    [screenKey],
  );
  // BJ-375 (audit DB-1, OQ-88): every tap is stored on the server at once, so it counts even if
  // the timer closes the category before "Klar". A refused tap is undone; a closed one is moot.
  const reviewGroups = current?.groups;
  const onToggle = useCallback(
    (groupKey: string) => {
      const on = !myReports.has(groupKey);
      flip(groupKey, on);
      const me = snapshot.me.userId;
      const userIds = reviewGroups?.find((g) => g.key === groupKey)?.userIds ?? [];
      Promise.all(
        userIds
          .filter((userId) => userId !== me)
          .map((userId) =>
            callRpc('set_report', {
              roomId,
              roundId,
              categoryIndex: index,
              userId,
              reported: on,
            }),
          ),
      ).catch((err: unknown) => {
        const code = codeOf(err);
        if (code === 'too_late') return;
        flip(groupKey, !on);
        showToast(errorMessage(t, code), 'error');
      });
    },
    [myReports, flip, snapshot.me.userId, reviewGroups, roomId, roundId, index, t],
  );

  const myDecisions = useMemo(
    () => (decisions.key === screenKey ? decisions.map : new Map<string, boolean | null>()),
    [decisions, screenKey],
  );
  const setDecision = useCallback(
    (groupKey: string, valid: boolean | null) =>
      setDecisions((prev) => {
        const map = new Map(prev.key === screenKey ? prev.map : []);
        map.set(groupKey, valid);
        return { key: screenKey, map };
      }),
    [screenKey],
  );
  const onHostDecide = useCallback(
    (group: ReviewGroup, valid: boolean | null) => {
      const before = myDecisions.get(group.key) ?? null;
      setDecision(group.key, valid);
      Promise.all(
        group.userIds.map((userId) =>
          callRpc('host_override', { roomId, roundId, categoryIndex: index, userId, valid }),
        ),
      ).catch((err: unknown) => {
        setDecision(group.key, before);
        showToast(errorMessage(t, codeOf(err)), 'error');
      });
    },
    [myDecisions, setDecision, roomId, roundId, index, t],
  );

  const sendDone = async () => {
    const groups = current?.groups ?? [];
    const me = snapshot.me.userId;
    const reportedUserIds = [
      ...new Set(
        groups
          .filter((g) => myReports.has(g.key) && g.autoInvalid === null && !g.userIds.includes(me))
          .flatMap((g) => g.userIds),
      ),
    ];
    setSending(true);
    try {
      const res = await callRpc('submit_reviews', {
        roomId,
        roundId,
        categoryIndex: index,
        reportedUserIds,
      });
      setDone({ key: screenKey, count: res.doneCount });
    } catch (err) {
      const code = codeOf(err);
      // The screen closed meanwhile: nothing to do, the next state arrives on the channel.
      if (code === 'too_late') setDone({ key: screenKey, count: doneCount });
      else showToast(errorMessage(t, code), 'error');
    } finally {
      setSending(false);
    }
  };

  const advance = async () => {
    setAdvancing(true);
    try {
      const next = await callRpc('advance_room', {
        roomId,
        expectedVersion: snapshot.room.stateVersion,
      });
      useRoom.getState().receiveSnapshot(next);
    } catch (err) {
      showToast(errorMessage(t, codeOf(err)), 'error');
    } finally {
      setAdvancing(false);
    }
  };

  const reviewMs = snapshot.room.settings.reviewTimer * 1000;
  const counter = t('review.doneCount', { count: doneCount, total: eligible });

  return (
    <Screen
      scroll={false}
      header={
        <GameHeader
          title={t('review.category', {
            name: category,
            index: index + 1,
            total: categories.length,
          })}
          letter={round?.letter ?? ''}
          deadlineAt={hostMode ? null : round?.reviewDeadlineAt}
          totalMs={reviewMs}
          clockOffsetMs={clockOffsetMs}
          reconnecting={reconnecting}
        />
      }
      footer={
        <>
          <Text color="textMuted" center testID="done-count" accessibilityLiveRegion="polite">
            {counter}
          </Text>
          {iAmDone ? (
            <>
              <Text center>{t('review.waiting', { count: doneCount, total: eligible })}</Text>
              {hostMode && isHost ? (
                <Button
                  label={t('review.hostNext')}
                  onPress={() => void advance()}
                  loading={advancing}
                />
              ) : hostMode ? (
                <Text variant="caption" color="textMuted" center>
                  {t('review.hostMovesOn')}
                </Text>
              ) : null}
            </>
          ) : (
            <Button
              label={t('review.done')}
              onPress={() => void sendDone()}
              loading={sending}
              disabled={!current}
            />
          )}
        </>
      }
    >
      <LostSubmission roundId={round?.id} />
      {index > 0 && roundId ? (
        <OutcomeFlash
          key={screenKey}
          roomId={roomId}
          roundId={roundId}
          categoryIndex={index - 1}
          category={categories[index - 1]?.name ?? ''}
        />
      ) : null}
      <Text variant="caption" color="textMuted" style={{ marginBottom: spacing.sm }}>
        {t('review.instructions')}
      </Text>
      {current === null ? (
        <View testID="review-loading" accessibilityLabel={t('common.loading')} accessible>
          {[0, 1, 2].map((i) => (
            <SkeletonCard key={i} />
          ))}
        </View>
      ) : current.groups === null ? (
        <View style={{ gap: spacing.md }}>
          <Text>{errorMessage(t, current.error)}</Text>
          <Button
            variant="secondary"
            label={t('common.retry')}
            onPress={() => setAttempt((a) => a + 1)}
          />
        </View>
      ) : current.groups.length === 0 ? (
        <Text center>{t('review.empty')}</Text>
      ) : (
        <FlatList
          testID="review-list"
          data={current.groups}
          keyExtractor={(g) => g.key}
          initialNumToRender={12}
          windowSize={7}
          extraData={{ myReports, iAmDone, sending, myDecisions }}
          renderItem={({ item }) => (
            <ReviewCard
              group={item}
              players={players}
              meId={snapshot.me.userId}
              reported={myReports.has(item.key)}
              locked={iAmDone || sending}
              onToggle={onToggle}
              hostCanDecide={canOverride}
              hostDecision={myDecisions.get(item.key) ?? null}
              onHostDecide={onHostDecide}
              searchUrl={googleSearchUrl(category, item.display, language)}
            />
          )}
        />
      )}
    </Screen>
  );
}

function SkeletonCard() {
  const { colors, radius, spacing } = useTheme();
  return (
    <View
      style={{
        height: 64,
        borderRadius: radius.md,
        backgroundColor: colors.surfaceAlt,
        marginBottom: spacing.sm,
      }}
    />
  );
}
