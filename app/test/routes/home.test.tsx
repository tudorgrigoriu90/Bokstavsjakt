import * as Notifications from 'expo-notifications';
import { Animated, Text } from 'react-native';
import { act, fireEvent, renderRouter, screen, within } from 'expo-router/testing-library';

import Home from '../../app/index';
import { useConnectivity } from '../../src/stores/connectivity';
import { useEntitlements } from '../../src/stores/entitlements';
import { useDailyStatus } from '../../src/stores/dailyStatus';
import { gameDate, stockholmDate } from '../../src/lib/time';
import { useSettings } from '../../src/stores/settings';
import { useProgress } from '../../src/stores/progress';
import { useSolo } from '../../src/stores/solo';
import { useAppVersion } from '../../src/version/appVersion';
import { useSession } from '../../src/stores/session';
import { noteLaunchRoute, resetProPromoForTests } from '../../src/pro/proPromo';
import { setPurchasesForTests } from '../../src/purchases';
import { createFakePurchases } from '../../src/purchases/fake';
import { completeOnboarding, resetStores, testProfile } from '../utils';

const stub = (name: string) =>
  function Stub() {
    return <Text>{name}</Text>;
  };

const routes = {
  index: Home,
  'room/create': stub('create'),
  join: stub('join'),
  daily: stub('daily'),
  solo: stub('solo'),
  store: stub('store'),
  public: stub('public'),
  pass: stub('pass'),
  profile: stub('profile'),
  'settings/index': stub('settings'),
};

beforeEach(completeOnboarding);
afterEach(() => {
  resetStores();
  resetProPromoForTests();
  useDailyStatus.setState({
    byLang: { sv: { lastPlayedDate: null, streak: 0 }, ro: { lastPlayedDate: null, streak: 0 } },
  });
});

async function renderHome() {
  await renderRouter(routes, { initialUrl: '/' });
  await screen.findByRole('header', { name: 'Kubi' });
}

describe('first-time card (BJ-481)', () => {
  it('invites a new player to try a solo round first', async () => {
    await renderHome();
    const card = screen.getByTestId('home-first-time');
    expect(within(card).getByText('Första gången här?')).toBeOnTheScreen();
    await fireEvent.press(
      screen.getByRole('button', {
        name: 'Första gången här?. Testa en omgång själv – det tar ett par minuter. Bjud sedan in dina vänner.',
      }),
    );
    expect(screen).toHavePathname('/solo');
  });

  it('is gone after the first finished game', async () => {
    useProgress.getState().finishGame();
    await renderHome();
    expect(screen.queryByTestId('home-first-time')).toBeNull();
  });

  it('is gone for a player from an older build who already played solo', async () => {
    useSolo.setState({ best: 40 });
    await renderHome();
    expect(screen.queryByTestId('home-first-time')).toBeNull();
  });
});

describe('notification permission (BJ-488, BJ-489)', () => {
  it('is asked once, after the first finished game, for the default notifications', async () => {
    const N = jest.mocked(Notifications);
    N.requestPermissionsAsync.mockClear();
    await renderHome();
    expect(N.requestPermissionsAsync).not.toHaveBeenCalled();
    resetStores();
    completeOnboarding();
    useProgress.getState().finishGame();
    await renderHome();
    await act(async () => undefined);
    expect(N.requestPermissionsAsync).toHaveBeenCalled();
    expect(useSettings.getState().notificationsAsked).toBe(true);
  });
});

describe('Home (BJ-140)', () => {
  it.each([
    ['Skapa rum', '/room/create'],
    ['Gå med med kod', '/join'],
    ['Dagens utmaning. Spela nu. Sverige', '/daily'],
    ['Öva själv. Mot klockan', '/solo'],
    ['Butik. Pro och paket', '/store'],
    ['Din profil', '/profile'],
    ['Inställningar', '/settings'],
  ])('"%s" opens %s', async (label, path) => {
    await renderHome();
    await fireEvent.press(screen.getByRole('button', { name: label }));
    expect(screen).toHavePathname(path);
  });

  it('gives the store tile a golden aura with ✦ for players without Pro (BJ-469)', async () => {
    const loop = jest.spyOn(Animated, 'loop');
    await renderHome();
    expect(screen.getByTestId('store-aura', { includeHiddenElements: true })).toBeOnTheScreen();
    expect(screen.getByText('✦ Butik')).toBeOnTheScreen();
    // The ✦ is decoration: the button keeps its plain name.
    expect(screen.getByRole('button', { name: 'Butik. Pro och paket' })).toBeOnTheScreen();
    expect(loop).toHaveBeenCalled();
    loop.mockRestore();
  });

  it('keeps the aura still with reduced motion (BJ-469)', async () => {
    useSettings.setState({ reduceMotion: true });
    const loop = jest.spyOn(Animated, 'loop');
    await renderHome();
    expect(screen.getByTestId('store-aura', { includeHiddenElements: true })).toBeOnTheScreen();
    expect(loop).not.toHaveBeenCalled();
    loop.mockRestore();
  });

  it('shows a plain store tile to Pro players (BJ-469)', async () => {
    useEntitlements.setState({ pro: true });
    await renderHome();
    expect(screen.queryByTestId('store-aura', { includeHiddenElements: true })).toBeNull();
    expect(screen.getByText('Butik')).toBeOnTheScreen();
    expect(screen.queryByText('✦ Butik')).toBeNull();
  });

  describe('Pro benefits on app open (BJ-470)', () => {
    beforeEach(() => {
      setPurchasesForTests(createFakePurchases());
      useEntitlements.setState({ pro: false, loaded: true });
      useSession.setState({ profile: testProfile({ ageConfirmed: true }) });
      noteLaunchRoute('/');
    });
    afterEach(() => setPurchasesForTests(null));

    it('shows the carousel to a 13+ player without Pro, once per launch', async () => {
      useProgress.setState({ gamesFinished: 1, layoutTipShown: true });
      await renderHome();
      expect(await screen.findByRole('header', { name: 'Kubi Pro' })).toBeOnTheScreen();
      expect(useSettings.getState().proPromoShownAt).not.toBeNull();
      expect(useSettings.getState().proPromoShownCount).toBe(1);
      await fireEvent.press(screen.getByRole('link', { name: 'Inte nu' }));
      expect(screen.queryByRole('header', { name: 'Kubi Pro' })).toBeNull();
    });

    it('never before the first finished game (BJ-491)', async () => {
      await renderHome();
      await act(async () => undefined);
      expect(screen.queryByRole('header', { name: 'Kubi Pro' })).toBeNull();
      expect(useSettings.getState().proPromoShownAt).toBeNull();
    });

    it('not again before its gap has passed (BJ-491)', async () => {
      useProgress.setState({ gamesFinished: 3, layoutTipShown: true });
      useSettings.setState({ proPromoShownAt: Date.now() - 86_400_000, proPromoShownCount: 1 });
      await renderHome();
      await act(async () => undefined);
      expect(screen.queryByRole('header', { name: 'Kubi Pro' })).toBeNull();
    });

    it('lets the one-time layout tip go first after the first game (BJ-483)', async () => {
      useProgress.getState().finishGame();
      await renderHome();
      await act(async () => undefined);
      expect(
        screen.getByRole('header', { name: 'Visste du? Du kan skriva på två sätt' }),
      ).toBeOnTheScreen();
      expect(screen.queryByRole('header', { name: 'Kubi Pro' })).toBeNull();
      expect(useSettings.getState().proPromoShownAt).toBeNull();
    });

    it.each([
      ['a Pro player', () => useEntitlements.setState({ pro: true })],
      ['entitlements not known yet', () => useEntitlements.setState({ loaded: false })],
      ['a player not confirmed 13+', () => useSession.setState({ profile: testProfile() })],
    ])('never for %s', async (_label, setup) => {
      setup();
      await renderHome();
      await act(async () => undefined);
      expect(screen.queryByRole('header', { name: 'Kubi Pro' })).toBeNull();
    });
  });

  it('keeps the primary actions in the bottom zone, Skapa rum first', async () => {
    await renderHome();
    const footer = screen.getByTestId('home-actions');
    const buttons = within(footer).getAllByRole('button');
    expect(buttons.map((b) => b.props.accessibilityLabel)).toEqual(['Skapa rum', 'Gå med med kod']);
  });

  it('shows the streak and the played state from the daily status', async () => {
    useDailyStatus.setState({
      byLang: {
        sv: { lastPlayedDate: stockholmDate(new Date()), streak: 4 },
        ro: { lastPlayedDate: null, streak: 0 },
      },
    });
    await renderHome();
    expect(
      screen.getByRole('button', {
        name: 'Dagens utmaning. Klar för idag. Sverige. Svit: 4 dagar i rad',
      }),
    ).toBeOnTheScreen();
    expect(screen.getByText('🔥 4 dagar', { includeHiddenElements: true })).toBeOnTheScreen();
  });

  it('uses the singular for a one-day streak and hides a zero streak', async () => {
    useDailyStatus.setState({
      byLang: {
        sv: { lastPlayedDate: '2000-01-01', streak: 1 },
        ro: { lastPlayedDate: null, streak: 0 },
      },
    });
    await renderHome();
    expect(screen.getByText('🔥 1 dag', { includeHiddenElements: true })).toBeOnTheScreen();
  });

  it('shows an offline banner and keeps solo practice enabled when offline', async () => {
    useConnectivity.setState({ online: false });
    await renderHome();
    expect(screen.getByText('Ingen anslutning. Öva själv fungerar ändå.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Skapa rum' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Gå med med kod' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: /Dagens utmaning/ })).toBeNull();
    expect(screen.getByText('Dagens utmaning laddas när du är online')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Öva själv. Mot klockan' }));
    expect(screen).toHavePathname('/solo');
  });

  it('shows "Spela med andra" only while the publicRooms flag is on (BJ-160)', async () => {
    await renderHome();
    expect(screen.queryByTestId('home-public')).toBeNull();
    useSession.setState({ profile: testProfile({ ageConfirmed: true }) });
    useAppVersion.setState({ flags: { publicRooms: true } });
    await fireEvent.press(
      await screen.findByRole('button', { name: 'Spela med andra. Offentliga rum och Snabbspel' }),
    );
    expect(screen).toHavePathname('/public');
  });

  it('hides "Spela med andra" from profiles that are not 13+ (BJ-410)', async () => {
    useAppVersion.setState({ flags: { publicRooms: true } });
    useSession.setState({ profile: testProfile({ ageConfirmed: false }) });
    await renderHome();
    expect(screen.queryByTestId('home-public')).toBeNull();
  });

  it('opens pass-and-play from Home, also offline (BJ-418)', async () => {
    useConnectivity.setState({ online: false });
    await renderHome();
    await fireEvent.press(
      screen.getByRole('button', { name: 'Flera spelare på en telefon: skicka runt' }),
    );
    expect(screen).toHavePathname('/pass');
  });

  it('has no offline banner when online', async () => {
    await renderHome();
    expect(screen.queryByText('Ingen anslutning. Öva själv fungerar ändå.')).toBeNull();
    expect(screen.queryByText(/🔥/, { includeHiddenElements: true })).toBeNull();
  });

  it("follows the game country: Romania's streak, flag and switch (BJ-358)", async () => {
    useSettings.setState({ gameLanguage: 'ro' });
    useDailyStatus.setState({
      byLang: {
        sv: { lastPlayedDate: '2000-01-01', streak: 9 },
        ro: { lastPlayedDate: gameDate(new Date(), 'ro'), streak: 2 },
      },
    });
    await renderHome();
    expect(
      screen.getByRole('button', {
        name: 'Dagens utmaning. Klar för idag. Rumänien. Svit: 2 dagar i rad',
      }),
    ).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Land: Rumänien. Byt land' })).toBeOnTheScreen();
  });
});
