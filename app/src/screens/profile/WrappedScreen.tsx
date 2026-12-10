import type { RpcResponse } from '@bokstavsjakt/protocol';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Share, View } from 'react-native';

import { toApiError, type ApiErrorCode } from '@/api/errors';
import { callRpc } from '@/api/rpc';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { TopBar } from '@/components/TopBar';
import { errorMessage, useT, type Translate } from '@/i18n';
import { useTheme } from '@/theme/useTheme';

type Wrapped = RpcResponse<'get_wrapped'>;
type Load =
  | { status: 'loading' }
  | { status: 'error'; code: ApiErrorCode }
  | { status: 'ready'; wrapped: Wrapped };

export interface WrappedScreenProps {
  onBack: () => void;
}

/**
 * The share text: the member's own numbers only, never a nickname or an answer (BJ-344 AC2).
 * Lines without data are left out.
 */
export function wrappedShareText(t: Translate, w: Wrapped): string {
  return [
    t('wrapped.shareTitle', { year: w.year }),
    `📅 ${t('wrapped.shareDays', { days: w.daysPlayed, points: w.dailyPoints })}`,
    ...(w.longestStreak > 0 ? [`🔥 ${t('wrapped.streak', { days: w.longestStreak })}`] : []),
    ...(w.bestLeague
      ? [`🏆 ${t('wrapped.league', { tier: t(`league.tier.${w.bestLeague}`) })}`]
      : []),
  ].join('\n');
}

/**
 * Ditt år i Bokstavsjakt (BJ-344): a Club member's own year, from the server, in December and
 * January. Shareable as text without other players' names or answers.
 */
export function WrappedScreen({ onBack }: WrappedScreenProps) {
  const t = useT();
  const { spacing } = useTheme();
  const [load, setLoad] = useState<Load>({ status: 'loading' });

  const fetchWrapped = useCallback(() => {
    callRpc('get_wrapped', {}).then(
      (wrapped) => setLoad({ status: 'ready', wrapped }),
      (err: unknown) => setLoad({ status: 'error', code: toApiError(err).code }),
    );
  }, []);
  useEffect(fetchWrapped, [fetchWrapped]);

  let body;
  let footer;
  if (load.status === 'loading') {
    body = <ActivityIndicator accessibilityLabel={t('common.loading')} />;
  } else if (load.status === 'error') {
    body = (
      <Text accessibilityLiveRegion="polite">
        {load.code === 'wrong_state' ? t('wrapped.closed') : errorMessage(t, load.code)}
      </Text>
    );
  } else {
    const w = load.wrapped;
    const rare = w.rareAnswers[0];
    body = (
      <View style={{ gap: spacing.md }}>
        <Text variant="h2" accessibilityRole="header">
          {t('wrapped.title', { year: w.year })}
        </Text>
        <Text variant="bodyBold">{t('wrapped.days', { days: w.daysPlayed })}</Text>
        <Text>{t('wrapped.points', { points: w.dailyPoints })}</Text>
        {w.longestStreak > 0 ? <Text>{t('wrapped.streak', { days: w.longestStreak })}</Text> : null}
        {w.bestDailyRank !== null ? (
          <Text>{t('wrapped.rank', { rank: w.bestDailyRank })}</Text>
        ) : null}
        {w.shieldsUsed > 0 ? <Text>{t('wrapped.shields', { shields: w.shieldsUsed })}</Text> : null}
        {w.bestLeague ? (
          <Text>{t('wrapped.league', { tier: t(`league.tier.${w.bestLeague}`) })}</Text>
        ) : null}
        {rare ? (
          <Text>
            {t('wrapped.rare', { text: rare.text, category: rare.category, letter: rare.letter })}
          </Text>
        ) : null}
      </View>
    );
    footer = (
      <Button
        label={t('wrapped.share')}
        onPress={() => void Share.share({ message: wrappedShareText(t, w) })}
      />
    );
  }

  return (
    <Screen
      header={<TopBar title={t('wrapped.screen')} onBack={onBack} backLabel={t('a11y.back')} />}
      footer={footer}
    >
      {body}
    </Screen>
  );
}
