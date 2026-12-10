import { getAvatar } from '@bokstavsjakt/content';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { toApiError, type ApiErrorCode } from '@/api/errors';
import { getMyStats, type MyStats } from '@/api/stats';
import { Avatar } from '@/components/Avatar';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { ListRow } from '@/components/ListRow';
import { Ornament } from '@/components/Ornament';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { TopBar } from '@/components/TopBar';
import { errorMessage, useT } from '@/i18n';
import { canShowUpsell, purchasesAvailable } from '@/pro/upsell';
import { ProBadgeToggle } from '@/screens/settings/ProBadgeToggle';
import { useConnectivity } from '@/stores/connectivity';
import { timeZoneOf } from '@/lib/time';
import { useEntitlements } from '@/stores/entitlements';
import { useSession } from '@/stores/session';
import { useSettings } from '@/stores/settings';
import { useStatsCache } from '@/stores/statsCache';
import { useTheme } from '@/theme/useTheme';

export interface ProfileStatsScreenProps {
  onBack: () => void;
  onEdit: () => void;
  /** "Utökad statistik" (FR-131, BJ-272). */
  onExtended: () => void;
  /** Opens the Club Wrapped (BJ-344); the row shows for members in December and January. */
  onWrapped?: () => void;
  now?: () => number;
}

/** HH:MM in the game country's time zone, like its daily challenge (OQ-70). */
function clock(ms: number): string {
  return new Intl.DateTimeFormat('sv-SE', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: timeZoneOf(useSettings.getState().gameLanguage),
  }).format(new Date(ms));
}

function Tile({ value, label }: { value: string; label: string }) {
  return (
    <View style={{ flexBasis: '45%', flexGrow: 1 }}>
      <Card accessibilityLabel={`${value} ${label}`}>
        <Text variant="h1">{value}</Text>
        <Text color="textMuted">{label}</Text>
      </Card>
    </View>
  );
}

/**
 * Profil (FR-130, docs/design/16): avatar, nickname, Pro badge and six stat tiles. Every number
 * comes from `get_my_stats`; the last answer is kept for offline use.
 */
export function ProfileStatsScreen({
  onBack,
  onEdit,
  onExtended,
  onWrapped,
  now = Date.now,
}: ProfileStatsScreenProps) {
  const t = useT();
  const { spacing } = useTheme();
  const profile = useSession((s) => s.profile);
  const pro = useEntitlements((s) => s.pro);
  const club = useEntitlements((s) => s.club);
  const [month] = useState(() => new Date(now()).getUTCMonth() + 1);
  const wrappedOpen = club && onWrapped !== undefined && (month === 12 || month === 1);
  const online = useConnectivity((s) => s.online);
  const cached = useStatsCache((s) => s.stats);
  const fetchedAt = useStatsCache((s) => s.fetchedAt);
  const [fresh, setFresh] = useState(false);
  const [error, setError] = useState<ApiErrorCode | null>(null);

  const fetchStats = useCallback(() => {
    getMyStats().then(
      (stats) => {
        useStatsCache.getState().save(stats, now());
        setFresh(true);
      },
      (err: unknown) => setError(toApiError(err).code),
    );
  }, [now]);

  useEffect(() => {
    if (online) fetchStats();
  }, [online, fetchStats]);

  const stats: MyStats | null = cached;
  let body;
  if (stats) {
    const empty = stats.gamesPlayed === 0 && stats.dailyStreak === 0;
    body = (
      <View style={{ gap: spacing.md }}>
        {!fresh && fetchedAt !== null ? (
          <Text variant="caption" color="textMuted" accessibilityLiveRegion="polite">
            {t('profile.cached', { time: clock(fetchedAt) })}
          </Text>
        ) : null}
        {empty ? (
          <View style={{ alignItems: 'center', gap: spacing.md }}>
            <Ornament />
            <Text center>{t('profile.empty')}</Text>
          </View>
        ) : (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }}>
            <Tile value={String(stats.gamesPlayed)} label={t('profile.stat.games')} />
            <Tile value={String(stats.wins)} label={t('profile.stat.wins')} />
            <Tile
              value={t('common.points', { count: Math.round(stats.averageRoundPoints) })}
              label={t('profile.stat.avg')}
            />
            <Tile
              value={t('common.points', { count: stats.bestRound })}
              label={t('profile.stat.best')}
            />
            <Tile value={stats.mostUsedLetter ?? '–'} label={t('profile.stat.letter')} />
            <Tile value={String(stats.dailyStreak)} label={t('profile.stat.streak')} />
          </View>
        )}
        {stats.shieldsLeft !== null && stats.shieldsLeft !== undefined ? (
          <Text color="textMuted">{t('profile.shieldsLeft', { left: stats.shieldsLeft })}</Text>
        ) : null}
      </View>
    );
  } else if (error || !online) {
    body = (
      <View style={{ gap: spacing.sm }}>
        <Text accessibilityLiveRegion="polite">{errorMessage(t, error ?? 'network')}</Text>
        {online ? (
          <Button
            variant="secondary"
            label={t('common.retry')}
            onPress={() => {
              setError(null);
              fetchStats();
            }}
          />
        ) : null}
      </View>
    );
  } else {
    body = <ActivityIndicator accessibilityLabel={t('common.loading')} />;
  }

  return (
    <Screen
      header={<TopBar title={t('profile.title')} onBack={onBack} backLabel={t('a11y.back')} />}
    >
      <View style={{ alignItems: 'center', gap: spacing.sm }}>
        <Avatar
          svg={profile?.avatar ? getAvatar(profile.avatar)?.svg : null}
          name={profile?.nickname ?? ''}
          accessibilityLabel={profile?.nickname ?? ''}
          size={96}
        />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Text variant="h2">{profile?.nickname ?? ''}</Text>
          {pro ? <Badge label={t('profile.pro')} variant="pro" /> : null}
        </View>
      </View>
      <ListRow label={t('profile.edit')} onPress={onEdit} />
      {body}
      <ListRow label={t('profile.extended')} onPress={onExtended} />
      {wrappedOpen ? <ListRow label={t('profile.wrapped')} onPress={onWrapped} /> : null}
      {!pro && !club && canShowUpsell({ screen: 'profile' }) ? (
        <Text variant="caption" color="textMuted">
          {purchasesAvailable() ? t('upsell.extendedStats') : t('upsell.web')}
        </Text>
      ) : null}
      <ProBadgeToggle />
    </Screen>
  );
}
