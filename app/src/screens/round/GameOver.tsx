import { getAvatar } from '@bokstavsjakt/content';
import type { PlayerView, RoomSnapshot } from '@bokstavsjakt/protocol';
import { router } from 'expo-router';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { AccessibilityInfo, FlatList, Pressable, View } from 'react-native';

import { ApiError } from '@/api/errors';
import { callRpc } from '@/api/rpc';
import { Avatar } from '@/components/Avatar';
import { Button } from '@/components/Button';
import { Ornament } from '@/components/Ornament';
import { Screen } from '@/components/Screen';
import { Sheet } from '@/components/Sheet';
import { Text } from '@/components/Text';
import { showToast } from '@/components/Toast';
import { TopBar } from '@/components/TopBar';
import { errorMessage, useT } from '@/i18n';
import { playSound } from '@/lib/feedback';
import { useGameHistory } from '@/stores/gameHistory';
import { useProgress } from '@/stores/progress';
import { useRoom } from '@/stores/room';
import type { ColorName } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { ReportSheet, type ReportTarget } from '../moderation/ReportSheet';
import { reportSnapshot } from '../moderation/snapshot';
import { AddFriends } from './AddFriends';
import { answersOf, latestResult, playerName, type RoundResult } from './results';

export interface GameOverProps {
  snapshot: RoomSnapshot;
  reconnecting?: boolean;
  /** The share button (BJ-217). */
  share?: ReactNode;
}

type Placement = RoundResult['players'][number];

/** Podium steps: centre 1st (wheat), left 2nd (blue), right 3rd (red); fills per docs/design/12. */
const STEPS: { rank: number; fill: ColorName; on: ColorName; height: number }[] = [
  { rank: 2, fill: 'secondary', on: 'onSecondary', height: 72 },
  { rank: 1, fill: 'accent', on: 'onAccent', height: 104 },
  { rank: 3, fill: 'primary', on: 'onPrimary', height: 56 },
];

const codeOf = (err: unknown) => (err instanceof ApiError ? err.code : 'unknown');

/**
 * Game over (docs/design/12, BJ-191): podium for the top 3 (ties share a step), the full
 * leaderboard, round-by-round detail, "Spela igen" for the host (rematch) or the waiting text,
 * and "Lämna". No purchase prompt or store navigation (FR-124).
 */
export function GameOver({ snapshot, share }: GameOverProps) {
  const t = useT();
  const { spacing } = useTheme();
  const result = latestResult(snapshot);
  const placements = useMemo(() => result?.players ?? [], [result]);
  const players = useMemo(
    () => new Map(snapshot.players.map((p) => [p.userId, p])),
    [snapshot.players],
  );
  const [rounds, setRounds] = useState(false);
  const [busy, setBusy] = useState<'rematch' | 'leave' | null>(null);
  const [report, setReport] = useState<ReportTarget | null>(null);

  const winners = placements.filter((p) => p.rank === 1);
  const headline =
    winners.length > 1
      ? t('gameOver.tie')
      : winners[0]?.userId === snapshot.me.userId
        ? t('gameOver.winnerYou')
        : winners[0]
          ? t('gameOver.winner', { name: playerName(t, players, winners[0].userId) })
          : '';

  useEffect(() => {
    if (headline) AccessibilityInfo.announceForAccessibility(headline);
    void playSound('podium');
    useProgress.getState().finishGame();
    // Once when the podium appears.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const rematch = async () => {
    setBusy('rematch');
    try {
      const next = await callRpc('rematch', { roomId: snapshot.room.id });
      useRoom.getState().receiveSnapshot(next);
    } catch (err) {
      showToast(errorMessage(t, codeOf(err)), 'error');
    } finally {
      setBusy(null);
    }
  };

  const leave = async () => {
    setBusy('leave');
    try {
      await callRpc('leave_room', { roomId: snapshot.room.id });
    } catch {
      // Leaving is best effort: the server times the seat out anyway.
    }
    setBusy(null);
    useRoom.getState().leave();
    useGameHistory.getState().reset();
    router.replace('/');
  };

  const host = playerName(t, players, snapshot.room.hostId);

  return (
    <Screen
      scroll={false}
      header={<TopBar title={t('gameOver.title')} />}
      footer={
        <>
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            {share ? <View style={{ flex: 1 }}>{share}</View> : null}
            <View style={{ flex: 1 }}>
              <Button
                variant="tertiary"
                label={t('gameOver.leave')}
                onPress={() => void leave()}
                loading={busy === 'leave'}
              />
            </View>
          </View>
          {snapshot.me.isHost ? (
            <Button
              label={t('gameOver.rematch')}
              onPress={() => void rematch()}
              loading={busy === 'rematch'}
            />
          ) : (
            <Text color="textMuted" center>
              {t('gameOver.waitingRematch', { name: host })}
            </Text>
          )}
        </>
      }
    >
      <FlatList
        testID="leaderboard"
        data={placements}
        keyExtractor={(p) => p.userId}
        initialNumToRender={12}
        ListHeaderComponent={
          <View style={{ alignItems: 'center', gap: spacing.sm, paddingBottom: spacing.md }}>
            <Ornament kind="flower" size={64} />
            <Text variant="h1" center accessibilityRole="header">
              {headline}
            </Text>
            <Podium placements={placements} players={players} />
          </View>
        }
        ListFooterComponent={
          <>
            <Button variant="link" label={t('gameOver.rounds')} onPress={() => setRounds(true)} />
            <AddFriends
              meId={snapshot.me.userId}
              players={snapshot.players}
              name={(id) => playerName(t, players, id)}
            />
          </>
        }
        renderItem={({ item }) => {
          const player = players.get(item.userId);
          const me = item.userId === snapshot.me.userId;
          return (
            <LeaderRow
              row={item}
              name={playerName(t, players, item.userId)}
              player={player}
              me={me}
              onReport={
                player && !me
                  ? () => setReport({ userId: player.userId, nickname: player.nickname })
                  : undefined
              }
            />
          );
        }}
      />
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
      <RoundsSheet
        visible={rounds}
        roomId={snapshot.room.id}
        meId={snapshot.me.userId}
        onClose={() => setRounds(false)}
      />
    </Screen>
  );
}

function Podium({
  placements,
  players,
}: {
  placements: Placement[];
  players: ReadonlyMap<string, PlayerView>;
}) {
  const t = useT();
  const { colors, spacing, border, radius, shape } = useTheme();
  const at = (rank: number) => placements.filter((p) => p.rank === rank);
  const names = (rank: number) =>
    at(rank)
      .map((p) => playerName(t, players, p.userId))
      .join(` ${t('common.and')} `) || '–';
  return (
    <View
      accessible
      accessibilityLabel={t('a11y.gameOver.podium', {
        first: names(1),
        second: names(2),
        third: names(3),
      })}
      testID="podium"
      style={{ flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm }}
    >
      {STEPS.map((step) => {
        const here = at(step.rank);
        if (here.length === 0) return null;
        return (
          <View
            key={step.rank}
            testID={`podium-${step.rank}`}
            style={{ alignItems: 'center', gap: spacing.xs }}
          >
            <View style={{ flexDirection: 'row' }}>
              {here.map((p) => {
                const player = players.get(p.userId);
                const name = playerName(t, players, p.userId);
                return (
                  <View key={p.userId} style={{ alignItems: 'center', maxWidth: 96 }}>
                    <Avatar
                      svg={player ? getAvatar(player.avatar)?.svg : null}
                      name={name}
                      accessibilityLabel={name}
                      size={step.rank === 1 ? 56 : 40}
                    />
                    <Text variant="label" numberOfLines={1}>
                      {name}
                    </Text>
                  </View>
                );
              })}
            </View>
            <View
              style={{
                width: 88,
                height: step.height,
                backgroundColor: colors[step.fill],
                borderWidth: border.thick,
                borderColor: colors.outline,
                borderTopLeftRadius: radius.sm,
                borderTopRightRadius: radius.sm,
                marginRight: shape.shadowOffset,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text variant="h2" color={step.on}>
                {String(step.rank)}
              </Text>
              <Text variant="label" color={step.on}>
                {t('common.points', { count: here[0]?.total ?? 0 })}
              </Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

function LeaderRow({
  row,
  name,
  player,
  me,
  onReport,
}: {
  row: Placement;
  name: string;
  player: PlayerView | undefined;
  me: boolean;
  /** Opens the report dialog (BJ-231); absent for yourself and for players who left. */
  onReport?: () => void;
}) {
  const t = useT();
  const { colors, size } = useTheme();
  const shown = me ? t('results.you', { name }) : name;
  return (
    <View
      style={{
        minHeight: 56,
        flexDirection: 'row',
        alignItems: 'center',
        borderBottomWidth: 1,
        borderBottomColor: colors.outline,
        backgroundColor: me ? colors.surfaceAlt : 'transparent',
      }}
    >
      <LeaderRowBody row={row} name={name} shown={shown} player={player} />
      {onReport ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('moderation.reportTitle', { name })}
          onPress={onReport}
          style={{
            minWidth: size.tap,
            minHeight: size.tap,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text color="textMuted" importantForAccessibility="no">
            {'⋮' /* i18n-ignore: overflow glyph */}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function LeaderRowBody({
  row,
  name,
  shown,
  player,
}: {
  row: Placement;
  name: string;
  shown: string;
  player: PlayerView | undefined;
}) {
  const t = useT();
  const { spacing } = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={t('a11y.gameOver.row', { rank: row.rank, name: shown, total: row.total })}
      style={{
        flex: 1,
        minHeight: 56,
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.sm,
      }}
    >
      <Text variant="h3" style={{ width: 28 }}>
        {String(row.rank)}
      </Text>
      <Avatar
        svg={player ? getAvatar(player.avatar)?.svg : null}
        name={name}
        accessibilityLabel={name}
        size={32}
      />
      <Text variant="bodyBold" numberOfLines={1} style={{ flex: 1 }}>
        {shown}
      </Text>
      <Text variant="h3">{String(row.total)}</Text>
    </View>
  );
}

function RoundsSheet({
  visible,
  roomId,
  meId,
  onClose,
}: {
  visible: boolean;
  roomId: string;
  meId: string;
  onClose: () => void;
}) {
  const t = useT();
  const history = useGameHistory();
  const rounds = history.roomId === roomId ? history.rounds : [];
  return (
    <Sheet
      visible={visible}
      title={t('gameOver.rounds')}
      onDismiss={onClose}
      dismissLabel={t('common.close')}
      testID="rounds-sheet"
    >
      {rounds.length === 0 ? (
        <Text>{t('gameOver.noRounds')}</Text>
      ) : (
        rounds.map((r) => {
          const mine = r.players.find((p) => p.userId === meId);
          return (
            <Text key={r.roundNumber}>
              {t('gameOver.roundLine', {
                number: r.roundNumber,
                letter: r.letter,
                points: mine?.points ?? 0,
                rank: mine?.rank ?? '–',
              })}
            </Text>
          );
        })
      )}
      <Button variant="tertiary" label={t('common.close')} onPress={onClose} />
    </Sheet>
  );
}
