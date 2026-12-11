import { DEFAULT_SETTINGS } from '@bokstavsjakt/game-core';
import { router } from 'expo-router';
import { Linking, Platform, Text } from 'react-native';
import { act, fireEvent, renderRouter, screen, within } from 'expo-router/testing-library';

import CreateRoom from '../../app/room/create/index';
import { useToasts } from '../../src/components/Toast';
import { PLAY_STORE_URL } from '../../src/config/brand';
import { useEntitlements } from '../../src/stores/entitlements';
import { useRoom } from '../../src/stores/room';
import { defaultRoomSettings, useRoomDraft } from '../../src/stores/roomDraft';
import { useSession } from '../../src/stores/session';
import { useSettings } from '../../src/stores/settings';
import { resetAppVersionForTests, useAppVersion } from '../../src/version/appVersion';
import { BASE_SNAPSHOT } from '../room';
import { fakeSupabase, resetStores, rpcFailure, testProfile } from '../utils';

const stub = (name: string) =>
  function Stub() {
    return <Text>{name}</Text>;
  };

const routes = {
  index: stub('home'),
  'room/create/index': CreateRoom,
  'room/create/categories': stub('categories'),
  'room/[id]': stub('lobby'),
  store: stub('store'),
};

async function open(opts: { pro?: boolean; adult?: boolean } = {}) {
  useEntitlements.setState({ pro: opts.pro ?? false, packs: [], allPacks: false, loaded: true });
  useSession.setState({ profile: testProfile({ ageConfirmed: opts.adult ?? true }) });
  await renderRouter(routes, { initialUrl: '/room/create' });
  await screen.findByRole('header', { name: 'Skapa rum' });
}

const press = (name: string | RegExp) => fireEvent.press(screen.getByRole('button', { name }));
const createButton = () => within(screen.getByTestId('create-actions')).getByRole('button');

afterEach(() => {
  resetAppVersionForTests();
  resetStores();
  useRoomDraft.getState().reset();
  useRoom.getState().leave();
  useToasts.setState({ current: null });
});

describe('Create room (BJ-156)', () => {
  it('shows the defaults with screen-reader labels', async () => {
    await open();
    expect(screen.getByRole('adjustable', { name: 'Antal omgångar, 5' })).toBeOnTheScreen();
    expect(screen.getByRole('adjustable', { name: 'Max spelare, 10' })).toBeOnTheScreen();
    expect(screen.getByRole('radio', { name: 'Normal 90 s' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Alla fält ifyllda' })).toBeChecked();
    expect(screen.getByRole('radio', { name: '20 s' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Snabbfraser' })).toBeChecked();
    expect(screen.getByRole('radio', { name: '0 p' })).toBeChecked();
    expect(screen.getByRole('button', { name: /^Kategorier \(8\)/ })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Bokstäver (25)' })).toBeOnTheScreen();
    expect(createButton().props.accessibilityLabel).toBe('Skapa rum');
  });

  it('caps a free host at 10 with the gentle Pro note', async () => {
    await open();
    expect(screen.getByText('Med Pro: upp till 50.')).toBeOnTheScreen();
    expect(screen.getByTestId('maxPlayers-inc')).toBeDisabled();
    await fireEvent.press(screen.getByTestId('maxPlayers-dec'));
    expect(screen.getByRole('adjustable', { name: 'Max spelare, 9' })).toBeOnTheScreen();
    expect(screen.queryByText('Med Pro: upp till 50.')).toBeNull();
    await fireEvent.press(screen.getByTestId('maxPlayers-inc'));
    await fireEvent.press(screen.getByRole('link', { name: 'Läs mer' }));
    expect(screen).toHavePathname('/store');
  });

  it('in the browser game the 10-player cap links to the app, not to Pro (BJ-282)', async () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await open();
    expect(screen.queryByText('Med Pro: upp till 50.')).toBeNull();
    expect(screen.getByText('Pro och kategoripaket finns i appen.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('link', { name: 'Ladda ner appen' }));
    expect(openURL).toHaveBeenCalledWith(PLAY_STORE_URL);
    jest.restoreAllMocks();
  });

  it('lets a Pro host go up to 50 without any note', async () => {
    await open({ pro: true });
    expect(screen.queryByText('Med Pro: upp till 50.')).toBeNull();
    const stepper = screen.getByRole('adjustable', { name: 'Max spelare, 10' });
    await fireEvent(stepper, 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
    expect(screen.getByRole('adjustable', { name: 'Max spelare, 11' })).toBeOnTheScreen();
    for (let i = 0; i < 45; i++) await fireEvent.press(screen.getByTestId('maxPlayers-inc'));
    expect(screen.getByRole('adjustable', { name: 'Max spelare, 50' })).toBeOnTheScreen();
    expect(screen.getByTestId('maxPlayers-inc')).toBeDisabled();
  });

  it('changes rounds within 1–20 and the other choices', async () => {
    await open();
    const rounds = screen.getByRole('adjustable', { name: 'Antal omgångar, 5' });
    await fireEvent(rounds, 'accessibilityAction', { nativeEvent: { actionName: 'decrement' } });
    expect(useRoomDraft.getState().settings.rounds).toBe(4);
    await fireEvent.press(screen.getByRole('radio', { name: 'Snabb 60 s' }));
    expect(screen.getByRole('radio', { name: 'Först klar' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('radio', { name: 'Endast tid' }));
    await fireEvent.press(screen.getByRole('radio', { name: 'Värden går vidare' }));
    await fireEvent.press(screen.getByRole('radio', { name: 'Av' }));
    await fireEvent.press(screen.getByRole('radio', { name: 'Lägst poäng' }));
    await fireEvent(
      screen.getByRole('switch', { name: 'Ensam kvar ger 15 p' }),
      'valueChange',
      true,
    );
    await fireEvent(
      screen.getByRole('switch', { name: 'Värden kan godkänna svar' }),
      'valueChange',
      true,
    );
    expect(useRoomDraft.getState().settings).toMatchObject({
      rounds: 4,
      timePreset: 'snabb',
      stopRule: 'time_only',
      reviewTimer: 0,
      chatMode: 'off',
      lateJoinScore: 'lowest',
      soleSurvivorBonus: true,
      hostOverride: true,
    });
  });

  it('disables free-text chat for an under-13 host', async () => {
    useAppVersion.setState({ flags: { freeTextChat: true } }); // off by default since BJ-371
    await open({ adult: false });
    expect(screen.getByRole('radio', { name: 'Fritext' })).toBeDisabled();
    expect(screen.getByText('Bara om alla i rummet är 13 år eller äldre.')).toBeOnTheScreen();
  });

  it('hides free-text chat while the freeTextChat flag is off (BJ-331)', async () => {
    useAppVersion.setState({ flags: { freeTextChat: false } });
    useRoomDraft.getState().update({ chatMode: 'free' });
    await open({ adult: true });
    expect(screen.queryByRole('radio', { name: 'Fritext' })).toBeNull();
    expect(screen.getByRole('radio', { name: 'Snabbfraser' })).toBeChecked();
    expect(screen.queryByText('Bara om alla i rummet är 13 år eller äldre.')).toBeNull();
  });

  it('opens the category picker', async () => {
    await open();
    await press(/^Kategorier \(8\)/);
    expect(screen).toHavePathname('/room/create/categories');
  });

  it('edits the letter pot in a sheet and requires at least one letter', async () => {
    await open();
    await press('Bokstäver (25)');
    expect(screen.getByRole('header', { name: 'Bokstäver i potten' })).toBeOnTheScreen();
    expect(screen.getByRole('checkbox', { name: 'Q' })).not.toBeChecked();
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Q' }));
    expect(screen.getByRole('checkbox', { name: 'Q' })).toBeChecked();
    expect(screen.getByText('26 bokstäver valda')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('link', { name: 'Återställ standard' }));
    expect(screen.getByText('25 bokstäver valda')).toBeOnTheScreen();
    await press('Klar');
    expect(screen.getByRole('button', { name: 'Bokstäver (25)' })).toBeOnTheScreen();
    await act(() => useRoomDraft.getState().update({ letters: [] }));
    await fireEvent.press(createButton());
    expect(screen.getByText('⚠ Välj minst en bokstav.')).toBeOnTheScreen();
  });

  it('validates the password locally and toggles its visibility', async () => {
    await open();
    await fireEvent(screen.getByRole('switch', { name: 'Lösenord' }), 'valueChange', true);
    const field = screen.getByTestId('password-field');
    await fireEvent.changeText(field, 'abc');
    expect(field.props.secureTextEntry).toBe(true);
    await fireEvent.press(screen.getByRole('link', { name: 'Visa lösenord' }));
    expect(screen.getByTestId('password-field').props.secureTextEntry).toBe(false);
    await fireEvent.press(screen.getByRole('link', { name: 'Dölj lösenord' }));
    await fireEvent.press(createButton());
    expect(screen.getAllByText('4–12 tecken. Dela det med dina vänner.').length).toBeGreaterThan(0);
    expect(screen.getByTestId('password-error')).toBeOnTheScreen();
  });

  it('creates the room and opens the lobby', async () => {
    const fake = fakeSupabase({ create_room: () => BASE_SNAPSHOT });
    await open();
    await fireEvent(screen.getByRole('switch', { name: 'Lösenord' }), 'valueChange', true);
    await fireEvent.changeText(screen.getByTestId('password-field'), 'hemlis');
    await fireEvent.press(createButton());
    expect(fake.rpc).toHaveBeenCalledWith('create_room', {
      p: { settings: { ...DEFAULT_SETTINGS }, password: 'hemlis' },
    });
    expect(await screen.findByText('lobby')).toBeOnTheScreen();
    expect(screen).toHavePathname(`/room/${BASE_SNAPSHOT.room.id}`);
    expect(useRoom.getState().data?.snapshot).toEqual(BASE_SNAPSHOT);
    expect(useRoomDraft.getState().settings.rounds).toBe(DEFAULT_SETTINGS.rounds);
  });

  it('creates a room in the game country, starting over a draft for another one (BJ-358)', async () => {
    const fake = fakeSupabase({ create_room: () => BASE_SNAPSHOT });
    useSettings.setState({ gameLanguage: 'ro' });
    await open();
    expect(screen.getByLabelText('Land: Rumänien')).toBeOnTheScreen();
    expect(screen.getByText(/^Oraș · Țară/)).toBeOnTheScreen();
    await fireEvent.press(createButton());
    expect(fake.rpc).toHaveBeenCalledWith('create_room', {
      p: { settings: defaultRoomSettings('ro') },
    });
    expect(defaultRoomSettings('ro')).toMatchObject({
      language: 'ro',
      categories: expect.arrayContaining([
        { id: 'klassiker.oras', name: 'Oraș', custom: false, dict: 'stad' },
      ]),
    });
    expect(defaultRoomSettings('sv')).toEqual(DEFAULT_SETTINGS);
  });

  it.each([
    ['pro_required', 'maxPlayers-error', 'Det här kräver Pro.'],
    ['custom_category_limit', 'categories-error', 'Du kan ha 3 egna kategorier per rum.'],
    ['pack_required', 'categories-error', 'Den här kategorin ingår i ett paket.'],
    ['profanity', 'categories-error', 'Det ordet går inte att använda. Välj ett annat.'],
    [
      'invalid_settings',
      'form-error',
      'Någon inställning är ogiltig. Kontrollera och försök igen.',
    ],
  ])('shows %s from the server under the related control', async (code, testID, text) => {
    fakeSupabase({
      create_room: () => {
        throw rpcFailure(code);
      },
    });
    await open();
    await fireEvent.press(createButton());
    expect(await screen.findByTestId(testID)).toHaveTextContent(`⚠ ${text}`);
  });

  it.each([
    [
      'pro_required',
      '{"field":"categories.2"}',
      'categories-error',
      'Flod eller sjö: Det här kräver Pro.',
    ],
    [
      'pack_required',
      '{"field":"categories.0"}',
      'categories-error',
      'Stad: Den här kategorin ingår i ett paket.',
    ],
    [
      'invalid_settings',
      '{"field":"categories.1.name"}',
      'categories-error',
      'Land: Någon inställning är ogiltig. Kontrollera och försök igen.',
    ],
    [
      'invalid_settings',
      '{"field":"maxPlayers"}',
      'maxPlayers-error',
      'Någon inställning är ogiltig. Kontrollera och försök igen.',
    ],
    [
      'profanity',
      '{"field":"password"}',
      'password-error',
      'Det ordet går inte att använda. Välj ett annat.',
    ],
    [
      'custom_category_limit',
      '{"field":"categories","limit":3}',
      'categories-error',
      'Du kan ha 3 egna kategorier per rum.',
    ],
    ['pro_required', 'not json', 'maxPlayers-error', 'Det här kräver Pro.'],
  ])('routes %s with detail %s to the named control', async (code, detail, testID, text) => {
    fakeSupabase({
      create_room: () => {
        throw rpcFailure(code, detail);
      },
    });
    await open();
    if (testID === 'password-error') {
      await fireEvent(screen.getByRole('switch', { name: 'Lösenord' }), 'valueChange', true);
      await fireEvent.changeText(screen.getByTestId('password-field'), 'hemlis');
    }
    await fireEvent.press(createButton());
    expect(await screen.findByTestId(testID)).toHaveTextContent(`⚠ ${text}`);
  });

  it('names the category in a local duplicate error', async () => {
    await open();
    await act(() =>
      useRoomDraft.getState().update({
        categories: [
          ...DEFAULT_SETTINGS.categories.slice(0, 3),
          { id: null, name: 'stad', custom: true, dict: null },
        ],
      }),
    );
    await fireEvent.press(createButton());
    expect(screen.getByTestId('categories-error')).toHaveTextContent(
      '⚠ stad: Någon inställning är ogiltig. Kontrollera och försök igen.',
    );
  });

  it('shows rate limits as a snackbar', async () => {
    fakeSupabase({
      create_room: () => {
        throw rpcFailure('rate_limited');
      },
    });
    await open();
    await fireEvent.press(createButton());
    expect(useToasts.getState().current?.text).toBe(
      'Lugn i stormen! Vänta en stund och försök igen.',
    );
  });

  it('shows the banned state', async () => {
    fakeSupabase({
      create_room: () => {
        throw rpcFailure('banned', '{"until":"2026-12-24T12:00:00Z"}');
      },
    });
    await open();
    await fireEvent.press(createButton());
    expect(await screen.findByRole('header', { name: 'Ditt konto är avstängt' })).toBeOnTheScreen();
  });

  it('checks Pro limits locally before calling the server', async () => {
    const fake = fakeSupabase();
    await open();
    await act(() => useRoomDraft.getState().update({ maxPlayers: 20 }));
    await fireEvent.press(createButton());
    expect(screen.getByTestId('maxPlayers-error')).toHaveTextContent('⚠ Det här kräver Pro.');
    expect(fake.rpc).not.toHaveBeenCalled();
  });

  it('loads entitlements when they are not known yet', async () => {
    const fake = fakeSupabase({
      get_entitlements: () => ({
        pro: true,
        packs: [],
        allPacks: false,
        club: false,
        clubExpiresAt: null,
      }),
    });
    useEntitlements.setState({ loaded: false });
    await renderRouter(routes, { initialUrl: '/room/create' });
    await screen.findByRole('header', { name: 'Skapa rum' });
    expect(fake.rpc).toHaveBeenCalledWith('get_entitlements', { p: {} });
    expect(await screen.findByRole('adjustable', { name: 'Max spelare, 10' })).toBeOnTheScreen();
    expect(screen.queryByText('Med Pro: upp till 50.')).toBeNull();
  });

  it('goes back', async () => {
    await renderRouter(routes, { initialUrl: '/' });
    await act(() => router.push('/room/create'));
    await press('Tillbaka');
    expect(screen).toHavePathname('/');
  });
});
