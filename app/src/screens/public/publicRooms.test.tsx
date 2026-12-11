import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';

import { useRoom } from '@/stores/room';
import { useSession } from '@/stores/session';
import { useSettings } from '@/stores/settings';
import { useAppVersion } from '@/version/appVersion';

import { BASE_SNAPSHOT } from '../../../test/room';
import { fakeSupabase, resetStores, rpcFailure, testProfile } from '../../../test/utils';
import { PublicRoomsScreen } from './PublicRoomsScreen';

const row = (code: string, playerCount: number, inGame = false) => ({
  code,
  playerCount,
  maxPlayers: 10,
  inGame,
  rounds: 5,
  categoryCount: 6,
});

let calls: { name: string; p: unknown }[];
function serve(rooms = [row('K7M3PX', 4), row('ABCDE2', 2, true)]) {
  calls = [];
  const log = (name: string) => (p: unknown) => {
    calls.push({ name, p });
    return name === 'list_public_rooms' ? { rooms } : BASE_SNAPSHOT;
  };
  return fakeSupabase({
    list_public_rooms: log('list_public_rooms'),
    quick_play: log('quick_play'),
    join_room: log('join_room'),
  });
}

beforeEach(() => {
  useAppVersion.setState({ flags: { publicRooms: true } });
  useSession.setState({ profile: testProfile({ ageConfirmed: true }) });
  jest.spyOn(router, 'replace').mockImplementation(() => undefined);
});
afterEach(() => {
  resetStores();
  jest.restoreAllMocks();
});

describe('public rooms (BJ-160)', () => {
  it('a banned player sees the date, never a raw placeholder (BJ-410)', async () => {
    fakeSupabase({
      list_public_rooms: () => ({ rooms: [] }),
      quick_play: () => {
        throw rpcFailure('banned', '{"until":"2026-12-24T12:00:00Z"}');
      },
    });
    await render(<PublicRoomsScreen onBack={jest.fn()} />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Snabbspel' }));
    expect(await screen.findByRole('header', { name: 'Ditt konto är avstängt' })).toBeOnTheScreen();
    expect(screen.getByText(/gå med i rum till .*24/)).toBeOnTheScreen();
    expect(screen.queryByText(/\{until\}/)).toBeNull();
  });

  it('lists open public rooms in the game country and joins one', async () => {
    serve();
    await render(<PublicRoomsScreen onBack={jest.fn()} />);
    expect(screen.getByRole('header', { name: 'Spela med andra' })).toBeOnTheScreen();
    expect(screen.getByText(/bara färdiga fraser/)).toBeOnTheScreen();
    const busy = await screen.findByLabelText(
      'Rum K7M3PX, 4 av 10 spelare, 5 omgångar, 6 kategorier',
    );
    expect(
      screen.getByLabelText('Rum ABCDE2, 2 av 10 spelare, 5 omgångar, 6 kategorier, spel pågår'),
    ).toBeOnTheScreen();
    expect(calls[0]).toEqual({ name: 'list_public_rooms', p: { lang: 'sv' } });
    await fireEvent.press(busy);
    await waitFor(() =>
      expect(router.replace).toHaveBeenCalledWith(`/room/${BASE_SNAPSHOT.room.id}`),
    );
    expect(calls.at(-1)).toEqual({ name: 'join_room', p: { code: 'K7M3PX' } });
    expect(useRoom.getState().data?.snapshot.room.id).toBe(BASE_SNAPSHOT.room.id);
  });

  it('Snabbspel joins or opens a room in the game country', async () => {
    useSettings.setState({ gameLanguage: 'ro' });
    serve([]);
    await render(<PublicRoomsScreen onBack={jest.fn()} />);
    expect(
      await screen.findByText('Inga öppna rum just nu. Tryck på Snabbspel för att starta ett.'),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Snabbspel' }));
    await waitFor(() => expect(router.replace).toHaveBeenCalled());
    expect(calls.at(-1)).toEqual({ name: 'quick_play', p: { lang: 'ro' } });
  });

  it('refreshes the list and shows errors as a message', async () => {
    const fake = serve();
    await render(<PublicRoomsScreen onBack={jest.fn()} />);
    await screen.findByText('K7M3PX');
    await fireEvent.press(screen.getByRole('button', { name: 'Uppdatera' }));
    await waitFor(() =>
      expect(calls.filter((c) => c.name === 'list_public_rooms')).toHaveLength(2),
    );
    fake.rpc.mockImplementation(async () => ({ data: null, error: rpcFailure('room_full') }));
    await fireEvent.press(screen.getByLabelText(/^Rum K7M3PX/));
    expect(await screen.findByText('Rummet är fullt.')).toBeOnTheScreen();
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('explains the 13+ rule and calls nothing when the player has not confirmed it', async () => {
    useSession.setState({ profile: testProfile({ ageConfirmed: false }) });
    const fake = serve();
    await render(<PublicRoomsScreen onBack={jest.fn()} />);
    expect(
      screen.getByText('Offentliga rum är bara för dig som är 13 år eller äldre.'),
    ).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Snabbspel' })).toBeNull();
    expect(fake.rpc).not.toHaveBeenCalled();
  });

  it('says the feature is closed while the flag is off', async () => {
    useAppVersion.setState({ flags: { publicRooms: false } });
    const fake = serve();
    await render(<PublicRoomsScreen onBack={jest.fn()} />);
    expect(screen.getByText('Den här funktionen är inte öppen ännu.')).toBeOnTheScreen();
    expect(fake.rpc).not.toHaveBeenCalled();
  });

  it('works in Romanian', async () => {
    useSettings.setState({ language: 'ro' });
    serve();
    await render(<PublicRoomsScreen onBack={jest.fn()} />);
    expect(screen.getByRole('header', { name: 'Joacă cu alții' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Joc rapid' })).toBeOnTheScreen();
    await screen.findByText('K7M3PX');
  });
});
