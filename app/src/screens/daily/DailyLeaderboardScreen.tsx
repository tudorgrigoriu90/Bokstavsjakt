import { getAvatar } from '@bokstavsjakt/content';
import { router } from 'expo-router';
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
import { gameDate } from '@/lib/time';
import { useEntitlements } from '@/stores/entitlements';
import { useSession } from '@/stores/session';
import { useSettings } from '@/stores/settings';
import { useTheme } from '@/theme/useTheme';
import { useFeatureFlag } from '@/version/appVersion';

import { useCountryName } from '../country/country';

export interface DailyLeaderboardScreenProps {
  onBack: () => void;
  now?: () => number;
}

type Load =
  | { status: 'loading' }
  | { status: 'error'; code: ApiErrorCode }
  | { status: 'ready'; board: DailyLeaderboard };

type Tab = 'country' | 'friends';

/** One leaderboard row: rank, avatar, nickname and points (shared with the Club league). */
export function Row({
  r,
  mine,
  pinned = false,
}: {
  r: LeaderboardRow;
  mine: boolean;
  pinned?: boolean;
}) {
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
 * Topplista (FR-072, docs/design/13): today's top 100 of the game country (OQ-70) or my friends (opt-in, OQ-27),
 * nickname and avatar only, with my own rank pinned at the bottom when it is outside the list.
 */
export function DailyLeaderboardScreen({ onBack, now = Date.now }: DailyLeaderboardScreenProps) {
  const t = useT();
  const countryName = useCountryName();
  const { spacing } = useTheme();
  const myId = useSession((s) => s.userId);
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [tab, setTab] = useState<Tab>('country');
  const [lang] = useState(() => useSettings.getState().gameLanguage);
  const friendsOn = useSettings((s) => s.friendsLeaderboard);
  const [date] = useState(() => gameDate(new Date(now()), lang));
  const club = useEntitlements((s) => s.club);
  // Friend leagues are a Club feature: no entry before Club can be bought (BJ-368).
  const clubOnSale = useFeatureFlag('club');

  const fetchBoard = useCallback(() => {
    getDailyLeaderboard(date, lang).then(
      (board) => setLoad({ status: 'ready', board }),
      (err: unknown) => setLoad({ status: 'error', code: toApiError(err).code }),
    );
  }, [date, lang]);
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
    const rows = tab === 'country' ? board.top : board.friends;
    const listed = rows.some((r) => r.userId === myId);
    const empty =
      tab === 'country'
        ? t('daily.board.empty')
        : t(friendsOn ? 'daily.friends.empty' : 'daily.friends.off');
    body = (
      <View style={{ flex: 1 }}>
        {/* Today's board is intermediate until midnight, then final (BJ-415). */}
        {board.final ? null : (
          <Text variant="caption" color="textMuted" accessibilityLiveRegion="polite">
            {t('daily.board.pending')}
          </Text>
        )}
        <FlatList
          data={rows}
          keyExtractor={(r) => r.userId}
          renderItem={({ item }) => <Row r={item} mine={item.userId === myId} />}
          ListEmptyComponent={<Text>{empty}</Text>}
        />
        {tab === 'country' && board.me && !listed ? <Row r={board.me} mine pinned /> : null}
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
          { value: 'country', label: countryName(lang) },
          { value: 'friends', label: t('daily.tab.friends') },
        ]}
      />
      {club ? (
        <Button
          variant="secondary"
          label={t('league.open')}
          onPress={() => router.push('/daily/league')}
        />
      ) : null}
      {club || clubOnSale ? (
        <Button
          variant="tertiary"
          label={t('league.private')}
          onPress={() => router.push('/daily/private')}
        />
      ) : null}
      {body}
    </Screen>
  );
}
