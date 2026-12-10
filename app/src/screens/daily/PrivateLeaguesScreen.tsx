import type { RpcResponse } from '@bokstavsjakt/protocol';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { toApiError } from '@/api/errors';
import { callRpc } from '@/api/rpc';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { TextField } from '@/components/TextField';
import { TopBar } from '@/components/TopBar';
import { errorMessage, useT } from '@/i18n';
import { useEntitlements } from '@/stores/entitlements';
import { useSession } from '@/stores/session';
import { useSettings } from '@/stores/settings';
import { useTheme } from '@/theme/useTheme';

import { Row } from './DailyLeaderboardScreen';

type PrivateLeague = RpcResponse<'get_private_leagues'>['leagues'][number];

export interface PrivateLeaguesScreenProps {
  onBack: () => void;
}

/**
 * Friend and office leagues (BJ-343): join with an invite code (anyone) or create one (Kubi Club),
 * and see each league's table of daily challenge points this week. Blocks and the profanity
 * filter are enforced by the server.
 */
export function PrivateLeaguesScreen({ onBack }: PrivateLeaguesScreenProps) {
  const t = useT();
  const { spacing } = useTheme();
  const myId = useSession((s) => s.userId);
  const club = useEntitlements((s) => s.club);
  const [lang] = useState(() => useSettings.getState().gameLanguage);
  const [leagues, setLeagues] = useState<PrivateLeague[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);

  const fail = useCallback((err: unknown) => setError(errorMessage(t, toApiError(err).code)), [t]);

  useEffect(() => {
    let live = true;
    callRpc('get_private_leagues', {}).then(
      (r) => {
        if (live) setLeagues(r.leagues);
      },
      (err: unknown) => {
        if (live) fail(err);
      },
    );
    return () => {
      live = false;
    };
  }, [fail]);

  /** Adds or replaces a league in the list after a join or create. */
  const upsert = (league: PrivateLeague) =>
    setLeagues((list) => [...(list ?? []).filter((l) => l.id !== league.id), league]);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  }

  const join = () =>
    run(async () => {
      upsert(await callRpc('join_private_league', { code: code.trim() }));
      setCode('');
    });
  const create = () =>
    run(async () => {
      upsert(await callRpc('create_private_league', { name: name.trim(), lang }));
      setName('');
    });
  const leave = (league: PrivateLeague) =>
    run(async () => {
      await callRpc('leave_private_league', { leagueId: league.id });
      setLeagues((list) => (list ?? []).filter((l) => l.id !== league.id));
    });

  const weekLabel = (week: string) => {
    const [, month, day] = week.split('-');
    return t('privateLeagues.week', { date: `${Number(day)}/${Number(month)}` });
  };

  return (
    <Screen
      header={
        <TopBar title={t('privateLeagues.title')} onBack={onBack} backLabel={t('a11y.back')} />
      }
    >
      <View style={{ gap: spacing.md }}>
        {error ? (
          <Text color="dangerText" accessibilityLiveRegion="assertive">
            {error}
          </Text>
        ) : null}
        {leagues === null && !error ? (
          <ActivityIndicator accessibilityLabel={t('common.loading')} />
        ) : null}
        {leagues?.length === 0 ? <Text>{t('privateLeagues.empty')}</Text> : null}
        {leagues?.map((league) => (
          <Card key={league.id} testID={`league-${league.id}`}>
            <View style={{ gap: spacing.xs }}>
              <Text variant="h3" accessibilityRole="header">
                {league.name}
              </Text>
              <Text selectable>{t('privateLeagues.code', { code: league.code })}</Text>
              <Text color="textMuted">{weekLabel(league.week)}</Text>
              {league.table.map((r) => (
                <Row key={r.userId} r={r} mine={r.userId === myId} />
              ))}
              <Button
                variant="tertiary"
                label={t('privateLeagues.leave')}
                accessibilityLabel={t('privateLeagues.leaveA11y', { name: league.name })}
                onPress={() => void leave(league)}
                disabled={busy}
              />
            </View>
          </Card>
        ))}
        <TextField
          label={t('privateLeagues.codeLabel')}
          value={code}
          onChangeText={setCode}
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={12}
        />
        <Button
          variant="secondary"
          label={t('privateLeagues.join')}
          onPress={() => void join()}
          disabled={busy || code.trim() === ''}
        />
        {club ? (
          <>
            <TextField
              label={t('privateLeagues.nameLabel')}
              value={name}
              onChangeText={setName}
              maxLength={24}
              showCounter
            />
            <Button
              label={t('privateLeagues.create')}
              onPress={() => void create()}
              disabled={busy || name.trim().length < 2}
            />
          </>
        ) : null}
      </View>
    </Screen>
  );
}
