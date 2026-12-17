import { getAvatar } from '@bokstavsjakt/content';
import { router, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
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
import { askNotificationsOnce } from '../../notifications/reminders';
import { gameDate } from '../../lib/time';
import { ProPromo } from '../../pro/ProPromo';
import { promoDue, shouldShowPromoThisLaunch } from '../../pro/proPromo';
import { purchasesAvailable } from '../../pro/upsell';
import { useConnectivity } from '../../stores/connectivity';
import { useCountryDaily } from '../../stores/dailyStatus';
import { useIsNewPlayer, useProgress } from '../../stores/progress';
import { useAgeConfirmed, useSession } from '../../stores/session';
import { useEntitlements } from '../../stores/entitlements';
import { useGameLanguage, useSettings } from '../../stores/settings';
import { useTheme } from '../../theme/useTheme';
import { useFeatureFlag } from '../../version/appVersion';
import { UpdateBanner } from '../../version/UpdateBanner';
import { COUNTRY_FLAGS, useCountryName } from '../country/country';
import { CountrySwitch } from '../country/CountrySwitch';
import { FriendInvites } from '../friends/FriendInvites';
import { LayoutTip } from './LayoutTip';
import { RecentRooms } from './RecentRooms';
import { SeasonCard } from './SeasonCard';
import { StoreTile } from './StoreTile';
import { UnusedAppBanner } from './UnusedAppBanner';

const go = (href: Href) => () => router.push(href);

/**
 * Home (docs/design/02, FR-010): daily card, solo and store tiles, and the two primary actions
 * pinned to the bottom zone. The store tile is the only purchase entry point on Home. Offline,
 * a banner shows and only solo practice (offline-capable) stays enabled.
 */
export function HomeScreen() {
  const t = useT();
  const countryName = useCountryName();
  const { spacing, size } = useTheme();
  const online = useConnectivity((s) => s.online);
  const profile = useSession((s) => s.profile);
  const adult = useAgeConfirmed();
  const promo = useLaunchPromo(adult);
  // Home follows the game country (OQ-70): its daily challenge, streak and seasons.
  const lang = useGameLanguage();
  const daily = useCountryDaily(lang);
  // Public rooms (BJ-160): hidden until the flag is switched on (D8).
  // BJ-410: and only for 13+ profiles, so nobody is led to a dead end.
  const publicRooms = useFeatureFlag('publicRooms') && adult;
  const streak = daily.streak;
  const newPlayer = useIsNewPlayer();
  const gamesFinished = useProgress((p) => p.gamesFinished);
  useEffect(() => {
    // BJ-488/489: notifications are on by default; the OS asks once, after a first game.
    if (gamesFinished > 0) void askNotificationsOnce(useSettings.getState().language);
  }, [gamesFinished]);
  const playedToday = daily.lastPlayedDate === gameDate(new Date(), lang);
  const country = countryName(lang);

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
    country,
    ...(streak > 0 ? [t('a11y.home.streak', { count: streak })] : []),
  ].join('. ');

  return (
    <>
      <ProPromo visible={promo.visible} onClose={promo.close} />
      <LayoutTip blocked={promo.visible} />
      <Screen
        header={
          <>
            <TopBar
              title={APP_NAME}
              right={
                <View style={{ flexDirection: 'row' }}>
                  <CountrySwitch />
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
            <UnusedAppBanner />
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
          {/* BJ-481: a new player does not know where to start; solo works alone and offline. */}
          {newPlayer ? (
            <Card
              raised
              onPress={go('/solo')}
              accessibilityLabel={`${t('home.firstTime.title')}. ${t('home.firstTime.body')}`}
              testID="home-first-time"
            >
              <Text variant="h3">{t('home.firstTime.title')}</Text>
              <Text>{t('home.firstTime.body')}</Text>
              <Text color="link">{`${t('home.firstTime.cta')} ›`}</Text>
            </Card>
          ) : null}
          <Card
            raised
            onPress={online ? go('/daily') : undefined}
            accessibilityLabel={online ? dailyLabel : undefined}
            testID="home-daily"
          >
            <View
              style={{ flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm }}
            >
              <Text variant="h3">
                {t('home.daily.title')} {COUNTRY_FLAGS[lang]}
              </Text>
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
            <StoreTile
              title={t('home.store.title')}
              subtitle={t('home.store.subtitle')}
              onPress={online ? go('/store') : undefined}
            />
          </View>
          {/* BJ-418: pass-and-play (BJ-219) straight from Home; it works offline, no server. */}
          <Card
            raised
            onPress={go('/pass')}
            accessibilityLabel={t('pass.entryA11y')}
            testID="home-pass"
          >
            <Text variant="h3">{t('pass.entry')}</Text>
            <Text color="link">{`${t('pass.entryHint')} ›`}</Text>
          </Card>
          {publicRooms ? (
            <Card
              raised
              onPress={online ? go('/public') : undefined}
              accessibilityLabel={`${t('publicRooms.entry')}. ${t('publicRooms.entryHint')}`}
              testID="home-public"
            >
              <Text variant="h3">{t('publicRooms.entry')}</Text>
              <Text color={online ? 'link' : 'textMuted'}>{`${t('publicRooms.entryHint')} ›`}</Text>
            </Card>
          ) : null}
          <FriendInvites />
          <Card
            raised
            onPress={online ? go('/friends') : undefined}
            accessibilityLabel={`${t('friends.entry')}. ${t('friends.entryHint')}`}
            testID="home-friends"
          >
            <Text variant="h3">{t('friends.entry')}</Text>
            <Text color={online ? 'link' : 'textMuted'}>{`${t('friends.entryHint')} ›`}</Text>
          </Card>
          <SeasonCard />
          <RecentRooms />
        </View>
      </Screen>
    </>
  );
}

/**
 * BJ-470: the Pro benefits carousel once per launch for a 13+ player without Pro, when the app
 * opened on Home (not from a link, a notification or onboarding) after the first finished game, and the growing gap (BJ-491) has passed.
 * The browser game sells nothing, so it never shows there.
 */
function useLaunchPromo(adult: boolean): { visible: boolean; close: () => void } {
  const pro = useEntitlements((s) => s.pro);
  const loaded = useEntitlements((s) => s.loaded);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!loaded || pro || !adult || !purchasesAvailable()) return undefined;
    const settings = useSettings.getState();
    if (!promoDue(settings.proPromoShownAt, settings.proPromoShownCount, Date.now())) {
      return undefined;
    }
    // BJ-491: never before the first finished game. BJ-483: the one-time layout tip goes first;
    // the Pro cards wait for another launch.
    const tip = useProgress.getState();
    if (tip.gamesFinished === 0 || !tip.layoutTipShown) return undefined;
    let alive = true;
    void shouldShowPromoThisLaunch().then((show) => {
      if (!show || !alive) return;
      const count = useSettings.getState().proPromoShownCount;
      useSettings.getState().update({ proPromoShownAt: Date.now(), proPromoShownCount: count + 1 });
      setVisible(true);
    });
    return () => {
      alive = false;
    };
  }, [loaded, pro, adult]);
  return { visible, close: () => setVisible(false) };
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
