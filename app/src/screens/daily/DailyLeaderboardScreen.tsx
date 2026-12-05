import { getAvatar } from '@bokstavsjakt/content';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, View } from 'react-native';

import { getDailyLeaderboard, type DailyLeaderboard, type LeaderboardRow } from '@/api/daily';
import { toApiError, type ApiErrorCode } from '@/api/errors';
import { Avatar } from '@/components/Avatar';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { SegmentedControl } from '@/components/SegmentedControl';
import { Text } from '@/components/Text';
import { TopBar } from '@/components/TopBar';
import { errorMessage, useT } from '@/i18n';
import { stockholmDate } from '@/lib/time';
import { useSession } from '@/stores/session';
import { useTheme } from '@/theme/useTheme';

export interface DailyLeaderboardScreenProps {
  onBack: () => void;
  now?: () => number;
}

type Load =
  | { status: 'loading' }
  | { status: 'error'; code: ApiErrorCode }
  | { status: 'ready'; board: DailyLeaderboard };

type Tab = 'sweden' | 'friends';

function Row({ r, mine, pinned = false }: { r: LeaderboardRow; mine: boolean; pinned?: boolean }) {
  const t = useT();
  const { spacing, colors } = useTheme();
  const name = mine ? t('daily.board.you', { name: r.nickname }) : r.nickname;
  // The pinned label already says it is my place, so it uses the plain nickname.
  const vars = { rank: r.rank, name: pinned ? r.nickname : name, points: r.points };
  return (
    <View
      accessible
      accessibilityLabel={t(pinned ? 'daily.board.mine' : 'daily.board.rowA11y', vars)}
      style={{
        minHeight: 56,
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.sm,
        borderBottomWidth: pinned ? 0 : 1,
        borderTopWidth: pinned ? 2 : 0,
        borderColor: colors.outline,
      }}
    >
      <Text variant="bodyBold" style={{ minWidth: 40 }}>
        {r.rank}
      </Text>
      <Avatar
        svg={getAvatar(r.avatar)?.svg}
        name={r.nickname}
        accessibilityLabel={r.nickname}
        size={32}
      />
      <Text style={{ flex: 1 }} variant={mine ? 'bodyBold' : 'body'}>
        {name}
      </Text>
      <Text>{t('common.points', { count: r.points })}</Text>
    </View>
  );
}

/**
 * Topplista (FR-072, docs/design/13): today's top 100 for Sweden or my friends (opt-in, OQ-27),
 * nickname and avatar only, with my own rank pinned at the bottom when it is outside the list.
 */
export function DailyLeaderboardScreen({ onBack, now = Date.now }: DailyLeaderboardScreenProps) {
  const t = useT();
  const { spacing } = useTheme();
  const myId = useSession((s) => s.userId);
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [tab, setTab] = useState<Tab>('sweden');
  const [date] = useState(() => stockholmDate(new Date(now())));

  const fetchBoard = useCallback(() => {
    getDailyLeaderboard(date).then(
      (board) => setLoad({ status: 'ready', board }),
      (err: unknown) => setLoad({ status: 'error', code: toApiError(err).code }),
    );
  }, [date]);
  useEffect(fetchBoard, [fetchBoard]);

  let body;
  if (load.status === 'loading') {
    body = <ActivityIndicator accessibilityLabel={t('common.loading')} />;
  } else if (load.status === 'error') {
    body = (
      <View style={{ gap: spacing.sm }}>
        <Text accessibilityLiveRegion="polite">{errorMessage(t, load.code)}</Text>
        <Button
          variant="secondary"
          label={t('common.retry')}
          onPress={() => {
            setLoad({ status: 'loading' });
            fetchBoard();
          }}
        />
      </View>
    );
  } else {
    const { board } = load;
    const rows = tab === 'sweden' ? board.top : board.friends;
    const listed = rows.some((r) => r.userId === myId);
    const empty = tab === 'sweden' ? t('daily.board.empty') : t('daily.friends.empty');
    body = (
      <View style={{ flex: 1 }}>
        <FlatList
          data={rows}
          keyExtractor={(r) => r.userId}
          renderItem={({ item }) => <Row r={item} mine={item.userId === myId} />}
          ListEmptyComponent={<Text>{empty}</Text>}
        />
        {tab === 'sweden' && board.me && !listed ? <Row r={board.me} mine pinned /> : null}
      </View>
    );
  }

  return (
    <Screen
      header={<TopBar title={t('daily.leaderboard')} onBack={onBack} backLabel={t('a11y.back')} />}
    >
      <SegmentedControl<Tab>
        label={t('daily.leaderboard')}
        value={tab}
        onChange={setTab}
        options={[
          { value: 'sweden', label: t('daily.tab.sweden') },
          { value: 'friends', label: t('daily.tab.friends') },
        ]}
      />
      {body}
    </Screen>
  );
}
