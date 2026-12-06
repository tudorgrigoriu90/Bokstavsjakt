import { getAvatar } from '@bokstavsjakt/content';
import { router, type Href } from 'expo-router';
import { Pressable, View } from 'react-native';

import { Avatar } from '../../components/Avatar';
import { Banner } from '../../components/Banner';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { Screen } from '../../components/Screen';
import { Text } from '../../components/Text';
import { TopBar } from '../../components/TopBar';
import { APP_NAME } from '../../config/brand';
import { useT } from '../../i18n';
import { stockholmDate } from '../../lib/time';
import { useConnectivity } from '../../stores/connectivity';
import { useDailyStatus } from '../../stores/dailyStatus';
import { useSession } from '../../stores/session';
import { useTheme } from '../../theme/useTheme';
import { UpdateBanner } from '../../version/UpdateBanner';
import { RecentRooms } from './RecentRooms';
import { SeasonCard } from './SeasonCard';

const go = (href: Href) => () => router.push(href);

/**
 * Home (docs/design/02, FR-010): daily card, solo and store tiles, and the two primary actions
 * pinned to the bottom zone. The store tile is the only purchase entry point on Home. Offline,
 * a banner shows and only solo practice (offline-capable) stays enabled.
 */
export function HomeScreen() {
  const t = useT();
  const { spacing, size } = useTheme();
  const online = useConnectivity((s) => s.online);
  const profile = useSession((s) => s.profile);
  const streak = useDailyStatus((s) => s.streak);
  const playedToday = useDailyStatus((s) => s.lastPlayedDate === stockholmDate(new Date()));

  const iconButton = {
    minWidth: size.tap,
    minHeight: size.tap,
    alignItems: 'center',
    justifyContent: 'center',
  } as const;
  const name = profile?.nickname ?? APP_NAME;
  const dailyStatus = playedToday ? t('home.daily.played') : t('home.daily.play');
  const dailyLabel = [
    t('a11y.home.daily', { status: dailyStatus }),
    ...(streak > 0 ? [t('a11y.home.streak', { count: streak })] : []),
  ].join('. ');

  return (
    <Screen
      header={
        <>
          <TopBar
            title={APP_NAME}
            right={
              <View style={{ flexDirection: 'row' }}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('a11y.home.profile')}
                  onPress={go('/profile')}
                  style={iconButton}
                >
                  <Avatar
                    svg={profile?.avatar ? getAvatar(profile.avatar)?.svg : null}
                    name={name}
                    accessibilityLabel={t('a11y.home.profile')}
                    size={32}
                  />
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('a11y.home.settings')}
                  onPress={go('/settings')}
                  style={iconButton}
                >
                  <Text variant="h2" color="onSecondary" importantForAccessibility="no">
                    {'⚙' /* i18n-ignore: gear glyph */}
                  </Text>
                </Pressable>
              </View>
            }
          />
          {online ? null : <Banner text={t('home.offline')} testID="home-offline" />}
          <UpdateBanner />
        </>
      }
      footer={
        <View testID="home-actions" style={{ gap: spacing.md }}>
          <Button label={t('home.createRoom')} onPress={go('/room/create')} disabled={!online} />
          <Button
            variant="secondary"
            label={t('home.joinRoom')}
            onPress={go('/join')}
            disabled={!online}
          />
        </View>
      }
    >
      <View style={{ gap: spacing.lg }}>
        <Card
          raised
          onPress={online ? go('/daily') : undefined}
          accessibilityLabel={online ? dailyLabel : undefined}
          testID="home-daily"
        >
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm }}>
            <Text variant="h3">{t('home.daily.title')}</Text>
            {streak > 0 ? (
              <Text variant="bodyBold" importantForAccessibility="no-hide-descendants">
                {t('home.daily.streak', { count: streak })}
              </Text>
            ) : null}
          </View>
          <Text color={online ? 'link' : 'textMuted'}>
            {online ? `${dailyStatus} ›` : t('home.daily.offline')}
          </Text>
        </Card>
        <View style={{ flexDirection: 'row', gap: spacing.md }}>
          <Tile
            title={t('home.solo.title')}
            subtitle={t('home.solo.subtitle')}
            onPress={go('/solo')}
          />
          <Tile
            title={t('home.store.title')}
            subtitle={t('home.store.subtitle')}
            onPress={online ? go('/store') : undefined}
          />
        </View>
        <SeasonCard />
        <RecentRooms />
      </View>
    </Screen>
  );
}

function Tile({
  title,
  subtitle,
  onPress,
}: {
  title: string;
  subtitle: string;
  onPress?: () => void;
}) {
  return (
    <View style={{ flex: 1 }}>
      <Card raised onPress={onPress} accessibilityLabel={`${title}. ${subtitle}`}>
        <Text variant="h3">{title}</Text>
        <Text color="textMuted">{subtitle}</Text>
      </Card>
    </View>
  );
}
