import type { RpcResponse } from '@bokstavsjakt/protocol';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, View } from 'react-native';

import { toApiError, type ApiErrorCode } from '@/api/errors';
import { callRpc } from '@/api/rpc';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { TopBar } from '@/components/TopBar';
import { errorMessage, useT } from '@/i18n';
import { gameDate } from '@/lib/time';
import { useSession } from '@/stores/session';
import { useSettings } from '@/stores/settings';
import { useTheme } from '@/theme/useTheme';

import { Row } from './DailyLeaderboardScreen';

type League = RpcResponse<'get_league'>;
type Load =
  | { status: 'loading' }
  | { status: 'error'; code: ApiErrorCode }
  | { status: 'ready'; league: League };

export interface LeagueScreenProps {
  onBack: () => void;
}

/**
 * The Club league (BJ-342): my tier this season in the game country, ranked by daily challenge
 * points, with how many move up and down when the month ends. Promotion and relegation are
 * computed on the server.
 */
export function LeagueScreen({ onBack }: LeagueScreenProps) {
  const t = useT();
  const { spacing } = useTheme();
  const myId = useSession((s) => s.userId);
  const [lang] = useState(() => useSettings.getState().gameLanguage);
  const [load, setLoad] = useState<Load>({ status: 'loading' });

  const fetchLeague = useCallback(() => {
    callRpc('get_league', { lang }).then(
      (league) => setLoad({ status: 'ready', league }),
      (err: unknown) => setLoad({ status: 'error', code: toApiError(err).code }),
    );
  }, [lang]);
  useEffect(fetchLeague, [fetchLeague]);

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
            fetchLeague();
          }}
        />
      </View>
    );
  } else {
    const { league } = load;
    // endsAt is midnight after the last day; show that last day as d/m.
    const [, month, day] = gameDate(new Date(Date.parse(league.endsAt) - 1), lang).split('-');
    const listed = league.table.some((r) => r.userId === myId);
    body = (
      <View style={{ flex: 1, gap: spacing.sm }}>
        <Text variant="h2" accessibilityRole="header">
          {t(`league.tier.${league.tier}`)}
        </Text>
        <Text color="textMuted">
          {t('league.endsOn', { date: `${Number(day)}/${Number(month)}` })}
        </Text>
        {league.promote > 0 ? <Text>{t('league.promote', { count: league.promote })}</Text> : null}
        {league.relegate > 0 ? (
          <Text>{t('league.relegate', { count: league.relegate })}</Text>
        ) : null}
        {league.last ? (
          <Text color="textMuted">
            {t(`league.last.${league.last.outcome}`, {
              tier: t(`league.tier.${league.last.tier}`),
            })}
          </Text>
        ) : null}
        <FlatList
          data={league.table}
          keyExtractor={(r) => r.userId}
          renderItem={({ item }) => <Row r={item} mine={item.userId === myId} />}
        />
        {!listed ? <Row r={league.me} mine pinned /> : null}
      </View>
    );
  }

  return (
    <Screen
      header={<TopBar title={t('league.title')} onBack={onBack} backLabel={t('a11y.back')} />}
    >
      {body}
    </Screen>
  );
}
