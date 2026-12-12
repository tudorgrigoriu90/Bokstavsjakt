import { Linking, Text } from 'react-native';
import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';

import { resetStores } from '../../../test/utils';
import { ErrorState, stateKindFor, type ErrorStateProps } from './ErrorState';

let props: ErrorStateProps = { code: 'unknown' };

const stub = (name: string) =>
  function Stub() {
    return <Text>{name}</Text>;
  };

const routes = {
  index: stub('home'),
  'state/index': () => <ErrorState {...props} />,
  solo: stub('solo'),
  store: stub('store'),
  'room/create': stub('create'),
};

async function show(p: ErrorStateProps) {
  props = p;
  await renderRouter(routes, { initialUrl: '/state' });
}

afterEach(() => {
  resetStores();
  jest.restoreAllMocks();
});

describe('stateKindFor (BJ-332)', () => {
  it.each([
    ['network', 'offline'],
    ['room_full', 'roomFull'],
    ['room_closed', 'roomClosed'],
    ['room_not_found', 'roomNotFound'],
    ['wrong_password', 'wrongPassword'],
    ['kicked', 'kicked'],
    ['blocked', 'blocked'],
    ['banned', 'banned'],
    ['update_required', 'versionTooOld'],
    ['unknown_country', 'unknownCountry'],
    ['rate_limited', 'unknown'],
    ['something_new', 'unknown'],
  ])('%s → %s', (code, kind) => {
    expect(stateKindFor(code)).toBe(kind);
  });
});

describe('ErrorState (BJ-332)', () => {
  it('offline: retry, or practise solo', async () => {
    const onRetry = jest.fn();
    await show({ code: 'network', onRetry });
    expect(screen.getByRole('header', { name: 'Ingen anslutning' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Försök igen' }));
    expect(onRetry).toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Öva själv' }));
    expect(screen).toHavePathname('/solo');
  });

  it('room full: the Pro note and Läs mer only at the free limit, outside play', async () => {
    await show({ code: 'room_full', params: { max: 10, hostIsPro: false } });
    expect(screen.getByRole('header', { name: 'Rummet är fullt' })).toBeOnTheScreen();
    expect(screen.getByText('Alla 10 platser är upptagna.')).toBeOnTheScreen();
    expect(screen.getByText('Med Pro: upp till 50.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Läs mer' }));
    expect(screen).toHavePathname('/store');
  });

  it.each([
    ['a Pro host', { max: 50, hostIsPro: true }],
    ['during play', { max: 10, hostIsPro: false, inPlay: true }],
    ['an unknown host', { max: 10 }],
  ])('room full: no upsell for %s', async (_label, params) => {
    await show({ code: 'room_full', params });
    expect(screen.queryByText('Med Pro: upp till 50.')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Läs mer' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Till startsidan' }));
    expect(screen).toHavePathname('/');
  });

  it('room full without a known size still reads well', async () => {
    await show({ code: 'room_full' });
    expect(screen.getByText('Alla platser är upptagna.')).toBeOnTheScreen();
  });

  it.each([
    ['room_closed', 'Rummet är stängt'],
    ['blocked', 'Du kan inte gå med i det här rummet'],
  ])('%s offers home and create own room', async (code, title) => {
    await show({ code });
    expect(screen.getByRole('header', { name: title })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Skapa eget rum' }));
    expect(screen).toHavePathname('/room/create');
  });

  it('room not found goes home', async () => {
    await show({ code: 'room_not_found' });
    expect(screen.getByRole('header', { name: 'Inget rum med den koden' })).toBeOnTheScreen();
    expect(screen.getAllByRole('button')).toHaveLength(1);
    await fireEvent.press(screen.getByRole('button', { name: 'Till startsidan' }));
    expect(screen).toHavePathname('/');
  });

  it('wrong password: retry, or home', async () => {
    const onRetry = jest.fn();
    await show({ code: 'wrong_password', onRetry });
    expect(screen.getByRole('header', { name: 'Fel lösenord' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Försök igen' }));
    expect(onRetry).toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Till startsidan' }));
    expect(screen).toHavePathname('/');
  });

  it('retry falls back to home when there is nothing to retry', async () => {
    await show({ code: 'rate_limited' });
    expect(screen.getByRole('header', { name: 'Något gick fel' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Försök igen' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Till startsidan' }));
    expect(screen).toHavePathname('/');
  });

  it.each([
    [{}, 'Du kan gå med igen om en stund.'],
    [{ minutes: 15 }, 'Du kan gå med igen om 15 minuter.'],
  ])('kicked %o is neutral', async (params, body) => {
    await show({ code: 'kicked', params });
    expect(
      screen.getByRole('header', { name: 'Du har tagits bort från rummet' }),
    ).toBeOnTheScreen();
    expect(screen.getByText(body)).toBeOnTheScreen();
  });

  it('banned shows the end date and a support mail link', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await show({ code: 'banned', params: { until: '2026-12-24T12:00:00Z' } });
    expect(screen.getByRole('header', { name: 'Ditt konto är avstängt' })).toBeOnTheScreen();
    expect(screen.getByText(/till 24 december 2026\. Dagens utmaning/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: /^Mejla / }));
    expect(open).toHaveBeenCalledWith(expect.stringMatching(/^mailto:/));
  });

  it('banned without an end date omits it', async () => {
    await show({ code: 'banned', params: { until: 'not a date' } });
    expect(screen.getByText(/^Du kan inte skapa eller gå med i rum\. /)).toBeOnTheScreen();
  });

  it('version too old blocks with only the update action', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await show({ code: 'update_required' });
    expect(screen.getByRole('header', { name: 'Dags att uppdatera' })).toBeOnTheScreen();
    expect(screen.getAllByRole('button')).toHaveLength(1);
    await fireEvent.press(screen.getByRole('button', { name: 'Uppdatera i Google Play' }));
    expect(open).toHaveBeenCalledWith(
      'https://play.google.com/store/apps/details?id=se.bokstavsjakt.app',
    );
  });

  it('a room of a country this build does not know offers the update and home (BJ-425)', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await show({ code: 'unknown_country', params: { inPlay: true } });
    expect(screen.getByRole('header', { name: 'Dags att uppdatera' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Uppdatera i Google Play' }));
    expect(open).toHaveBeenCalledWith(
      'https://play.google.com/store/apps/details?id=se.bokstavsjakt.app',
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Till startsidan' }));
    expect(screen.getByText('home')).toBeOnTheScreen();
  });
});
