import { getAvatar } from '@bokstavsjakt/content';
import type { PlayerView, RoomSnapshot } from '@bokstavsjakt/protocol';
import { memo, useMemo, useState, type ReactNode } from 'react';
import { FlatList, Pressable, View } from 'react-native';

import { ApiError } from '@/api/errors';
import { callRpc } from '@/api/rpc';
import { Avatar } from '@/components/Avatar';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { ExampleWords } from '@/components/ExampleWords';
import { Screen } from '@/components/Screen';
import { Sheet } from '@/components/Sheet';
import { Text } from '@/components/Text';
import { showToast } from '@/components/Toast';
import { roomCountry, type GameLanguage } from '@/countries';
import { isKnownWord } from '@/dictionary/knownWord';
import { errorMessage, useT } from '@/i18n';
import { remainingMs } from '@/realtime/clock';
import { useRoom } from '@/stores/room';
import { useTheme } from '@/theme/useTheme';

import { LostSubmission } from './LostSubmission';
import { GameHeader } from './GameHeader';
import { ReportSheet, type ReportTarget } from '../moderation/ReportSheet';
import { reportSnapshot } from '../moderation/snapshot';
import {
  answerReason,
  answersOf,
  latestResult,
  playerName,
  rankChange,
  type RoundResult,
} from './results';
import { useNow } from './useNow';

export interface RoundResultsProps {
  snapshot: RoomSnapshot;
  clockOffsetMs: number;
  reconnecting?: boolean;
  /** Reactions / chat (BJ-222) between the list and the button. */
  social?: ReactNode;
}

type ResultRow = RoundResult['players'][number];

/**
 * Round results (docs/design/11, BJ-190): rank, round points, total and ▲▼ change per player,
 * virtualised for 50 players; a tap opens the per-category detail. The host continues; the
 * others see the countdown to the automatic next round. No upsell (FR-124).
 */
export function RoundResults({
  snapshot,
  clockOffsetMs,
  reconnecting = false,
  social,
}: RoundResultsProps) {
  const t = useT();
  const result = latestResult(snapshot);
  const players = useMemo(
    () => new Map(snapshot.players.map((p) => [p.userId, p])),
    [snapshot.players],
  );
  const [detail, setDetail] = useState<string | null>(null);
  const [report, setReport] = useState<ReportTarget | null>(null);
  const [busy, setBusy] = useState(false);
  const number = result?.roundNumber ?? snapshot.room.currentRound;
  const last = snapshot.room.currentRound >= snapshot.room.totalRounds;

  const next = async () => {
    setBusy(true);
    try {
      const snap = await callRpc('advance_room', {
        roomId: snapshot.room.id,
        expectedVersion: snapshot.room.stateVersion,
      });
      useRoom.getState().receiveSnapshot(snap);
    } catch (err) {
      showToast(errorMessage(t, err instanceof ApiError ? err.code : 'unknown'), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen
      scroll={false}
      header={
        <GameHeader
          title={t('results.title', { number, total: snapshot.room.totalRounds })}
          letter={result?.letter ?? snapshot.round?.letter ?? ''}
          clockOffsetMs={clockOffsetMs}
          reconnecting={reconnecting}
        />
      }
      footer={
        <>
          {social}
          {snapshot.me.isHost ? (
            <Button
              label={last ? t('results.lastRound') : t('results.next')}
              onPress={() => void next()}
              loading={busy}
            />
          ) : (
            <NextIn deadlineAt={snapshot.room.deadlineAt} clockOffsetMs={clockOffsetMs} />
          )}
        </>
      }
    >
      <LostSubmission roundId={snapshot.round?.id} />
      <Header />
      <FlatList
        testID="results-list"
        data={result?.players ?? []}
        keyExtractor={(r) => r.userId}
        initialNumToRender={12}
        windowSize={7}
        renderItem={({ item }) => (
          <ResultRowView
            row={item}
            player={players.get(item.userId)}
            name={playerName(t, players, item.userId)}
            me={item.userId === snapshot.me.userId}
            onPress={setDetail}
          />
        )}
      />
      {result && detail ? (
        <DetailSheet
          result={result}
          dicts={snapshot.room.settings.categories.map((c) => c.dict)}
          lang={roomCountry(snapshot.room.settings.language)}
          userId={detail}
          mine={detail === snapshot.me.userId}
          name={playerName(t, players, detail)}
          onClose={() => setDetail(null)}
          onReport={
            detail !== snapshot.me.userId && players.has(detail)
              ? () => {
                  setDetail(null);
                  setReport({ userId: detail, nickname: playerName(t, players, detail) });
                }
              : undefined
          }
        />
      ) : null}
      <ReportSheet
        target={report}
        roomId={snapshot.room.id}
        snapshot={
          report
            ? reportSnapshot({
                nickname: report.nickname,
                answers: answersOf(result, report.userId),
              })
            : undefined
        }
        onClose={() => setReport(null)}
      />
    </Screen>
  );
}

function Header() {
  const t = useT();
  const { spacing } = useTheme();
  return (
    <View
      importantForAccessibility="no-hide-descendants"
      style={{ flexDirection: 'row', gap: spacing.sm, paddingBottom: spacing.xs }}
    >
      <Text variant="label" color="textMuted" style={{ width: 28 }}>
        {t('results.col.rank')}
      </Text>
      <Text variant="label" color="textMuted" style={{ flex: 1 }}>
        {t('results.col.player')}
      </Text>
      <Text variant="label" color="textMuted">
        {t('results.col.round')}
      </Text>
      <Text variant="label" color="textMuted" style={{ width: 56, textAlign: 'right' }}>
        {t('results.col.total')}
      </Text>
    </View>
  );
}

interface RowProps {
  row: ResultRow;
  player: PlayerView | undefined;
  name: string;
  me: boolean;
  onPress: (userId: string) => void;
}

const ResultRowView = memo(function ResultRowView({ row, player, name, me, onPress }: RowProps) {
  const t = useT();
  const { colors, spacing, border, radius } = useTheme();
  const change = rankChange(t, row.rank, row.prevRank);
  const shown = me ? t('results.you', { name }) : name;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('a11y.results.row', {
        rank: row.rank,
        name: shown,
        points: row.points,
        total: row.total,
        change: change.spoken,
      })}
      onPress={() => onPress(row.userId)}
      style={{
        minHeight: 56,
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.sm,
        paddingHorizontal: spacing.xs,
        backgroundColor: me ? colors.surfaceAlt : 'transparent',
        borderWidth: me ? border.thick : 0,
        borderColor: colors.outline,
        borderRadius: radius.sm,
        borderBottomWidth: me ? border.thick : 1,
      }}
    >
      <Text variant="h3" style={{ width: 28 }}>
        {String(row.rank)}
      </Text>
      <Avatar
        svg={player ? getAvatar(player.avatar)?.svg : null}
        name={name}
        accessibilityLabel={t('a11y.avatar', { name })}
        size={32}
      />
      <Text variant="bodyBold" numberOfLines={1} style={{ flex: 1 }}>
        {shown}
      </Text>
      <Text variant="caption" color="textMuted">
        {change.symbol}
      </Text>
      <Text variant="h3">{`+${row.points}` /* i18n-ignore: number */}</Text>
      <Text variant="h3" style={{ width: 56, textAlign: 'right' }}>
        {String(row.total)}
      </Text>
    </Pressable>
  );
});

/** Answers that can carry "✓ Känt ord": not empty, not struck through automatically. */
const NOT_CHECKED = new Set(['empty', 'wrong_letter', 'profanity']);

function DetailSheet({
  result,
  dicts,
  lang,
  userId,
  mine,
  name,
  onClose,
  onReport,
}: {
  result: RoundResult;
  /** Word list type per room category index (`settings.categories[i].dict`). */
  dicts: readonly (string | null)[];
  /** The room's language: its word lists decide "✓ Känt ord". */
  lang: GameLanguage;
  userId: string;
  /** My own detail: missed categories get example words (BJ-485). */
  mine: boolean;
  name: string;
  onClose: () => void;
  /** Report this player (BJ-231); absent for yourself and for players who left. */
  onReport?: () => void;
}) {
  const t = useT();
  const { spacing } = useTheme();
  const points = result.players.find((p) => p.userId === userId)?.points ?? 0;
  const reviewers = Math.max(1, result.players.length - 1);
  const rows = result.categories.map((c) => {
    const answer = c.answers.find((a) => a.userId === userId) ?? null;
    const known =
      answer !== null &&
      !NOT_CHECKED.has(answer.reason ?? '') &&
      isKnownWord(dicts[c.index] ?? null, answer.text, lang);
    return { name: c.name, answer, known, dict: dicts[c.index] ?? null };
  });
  const submitted = rows.some((r) => r.answer !== null);
  return (
    <Sheet
      visible
      title={t('results.detail.title', { name, number: result.roundNumber, points })}
      onDismiss={onClose}
      dismissLabel={t('common.close')}
      testID="result-detail"
    >
      {submitted ? (
        rows.map(({ name: category, answer, known, dict }) => {
          const ok = answer?.valid === true;
          const text = answer?.text ? answer.text : '–';
          const why = answer ? answerReason(t, answer, reviewers) : t('results.reason.empty');
          const line = t('results.detail.line', {
            icon: ok ? '✓' : '✕',
            points: answer?.points ?? 0,
            reason: why,
          });
          return (
            <View key={category}>
              <View
                accessible
                accessibilityLabel={`${category}, ${text}, ${line}${known ? t('a11y.review.known') : ''}`}
                style={{ flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' }}
              >
                <Text variant="label" style={{ width: 88 }}>
                  {category}
                </Text>
                <Text style={{ flex: 1 }}>{text}</Text>
                {known ? <Badge variant="known" label={t('review.knownWord')} /> : null}
                <Text color={ok ? 'successText' : 'dangerText'}>{line}</Text>
              </View>
              {mine && !ok ? <ExampleWords dict={dict} letter={result.letter} lang={lang} /> : null}
            </View>
          );
        })
      ) : (
        <Text>{t('results.didNotSubmit')}</Text>
      )}
      {onReport ? (
        <Button
          variant="tertiary"
          label={t('moderation.reportTitle', { name })}
          onPress={onReport}
        />
      ) : null}
      <Button variant="tertiary" label={t('common.close')} onPress={onClose} />
    </Sheet>
  );
}

function NextIn({
  deadlineAt,
  clockOffsetMs,
}: {
  deadlineAt: string | null;
  clockOffsetMs: number;
}) {
  const t = useT();
  const now = useNow(500);
  const left = remainingMs(deadlineAt, clockOffsetMs, now);
  return (
    <Text color="textMuted" center testID="next-in">
      {left === null
        ? t('results.waitingHost')
        : t('results.nextIn', { seconds: Math.ceil(left / 1000) })}
    </Text>
  );
}
