import { act, renderRouter, screen } from 'expo-router/testing-library';

import RoomRoute from '../../app/room/[id]/index';
import { useRecentRooms } from '../../src/stores/recentRooms';
import { useRoom } from '../../src/stores/room';
import { installRoomChannel, publicSnapshot, roomEvent, ROOM_ID, ME, stateSnapshot } from '../room';
import { fakeSupabase, resetStores, rpcFailure } from '../utils';

async function open(handlers: Record<string, (p: unknown) => unknown>) {
  const fake = fakeSupabase(handlers);
  const channel = installRoomChannel(fake.client);
  await renderRouter({ 'room/[id]/index': RoomRoute }, { initialUrl: `/room/${ROOM_ID}` });
  await act(async () => channel.status('SUBSCRIBED'));
  return { fake, channel };
}

afterEach(() => {
  useRoom.getState().leave();
  resetStores();
});

describe('room route (/room/[id])', () => {
  it('connects and shows the lobby placeholder, then the letter reveal', async () => {
    const lobby = stateSnapshot('LOBBY', { round: null, room: { stateVersion: 3 } });
    const { channel } = await open({ get_room_snapshot: () => lobby });
    expect(await screen.findByRole('header', { name: 'Rummet' })).toBeOnTheScreen();
    const reveal = stateSnapshot('LETTER_REVEAL', { room: { stateVersion: 4 } });
    await act(async () => channel.emit(roomEvent('state_changed', 4, publicSnapshot(reveal))));
    expect(await screen.findByRole('header', { name: 'Omgång 2 av 5' })).toBeOnTheScreen();
  });

  it('shows "Ansluter…" until the first snapshot', async () => {
    installRoomChannel(
      fakeSupabase({ get_room_snapshot: () => new Promise(() => undefined) }).client,
    );
    await renderRouter({ 'room/[id]/index': RoomRoute }, { initialUrl: `/room/${ROOM_ID}` });
    expect(screen.getByText('Ansluter…')).toBeOnTheScreen();
  });

  it('shows the error state when the room is gone', async () => {
    await open({
      get_room_snapshot: () => {
        throw rpcFailure('room_closed');
      },
    });
    expect(await screen.findByText('Rummet är stängt')).toBeOnTheScreen();
  });

  it('asks for an update instead of guessing a country this build does not know (BJ-425)', async () => {
    const base = stateSnapshot('LOBBY', { round: null, room: { stateVersion: 3 } });
    const lobby = stateSnapshot('LOBBY', {
      round: null,
      room: { stateVersion: 3, settings: { ...base.room.settings, language: 'zz' } },
    });
    await open({ get_room_snapshot: () => lobby });
    expect(await screen.findByRole('header', { name: 'Dags att uppdatera' })).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Rummet spelas i ett land som den här versionen inte har än. Uppdatera appen för att vara med.',
      ),
    ).toBeOnTheScreen();
  });

  it('shows the kicked state', async () => {
    const lobby = stateSnapshot('LOBBY', { round: null, room: { stateVersion: 3 } });
    const { channel } = await open({ get_room_snapshot: () => lobby });
    await screen.findByRole('header', { name: 'Rummet' });
    await act(async () =>
      channel.emit(roomEvent('player_left', 4, { userId: ME, reason: 'kicked' })),
    );
    expect(await screen.findByText('Du har tagits bort från rummet')).toBeOnTheScreen();
  });

  it.each(['LOBBY', 'ANSWERING', 'VALIDATING'] as const)(
    'a CLOSED snapshot during %s shows "Rummet är stängt" and forgets the room (BJ-373)',
    async (phase) => {
      const before = stateSnapshot(phase, { room: { stateVersion: 3 } });
      useRecentRooms.setState({
        rooms: [{ code: before.room.code, hostName: 'Värd', at: 1 }],
      });
      const { channel } = await open({ get_room_snapshot: () => before });
      const closed = stateSnapshot('CLOSED', { room: { stateVersion: 4 } });
      await act(async () => channel.emit(roomEvent('state_changed', 4, publicSnapshot(closed))));
      expect(await screen.findByText('Rummet är stängt')).toBeOnTheScreen();
      expect(useRecentRooms.getState().rooms).toEqual([]);
    },
  );
});
