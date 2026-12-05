import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import { useConnectivity } from '@/stores/connectivity';
import {
  RECENT_CHECK_MS,
  RECENT_MAX,
  startRecentRoomsSync,
  useRecentRooms,
} from '@/stores/recentRooms';
import { useRoom } from '@/stores/room';

import { BASE_SNAPSHOT } from '../../../test/room';
import { fakeSupabase, resetStores, rpcFailure } from '../../../test/utils';
import { RecentRooms } from './RecentRooms';

const T0 = Date.parse('2026-12-05T10:00:00Z');
const row = (code: string, hostName: string, at = T0) => ({ code, hostName, at });

let asked: unknown[];
function serve(open: Record<string, boolean>) {
  asked = [];
  return fakeSupabase({
    room_status: (p) => {
      asked.push(p);
      const codes = (p as { codes: string[] }).codes;
      return { rooms: codes.map((code) => ({ code, open: open[code] ?? false, playerCount: 2 })) };
    },
  });
}

beforeEach(() => {
  useRecentRooms.setState({ rooms: [], open: null, checkedAt: null });
  jest.spyOn(router, 'push').mockImplementation(() => undefined);
});
afterEach(() => {
  resetStores();
  jest.restoreAllMocks();
});

describe('recent rooms store (BJ-142 AC1)', () => {
  it('keeps the 5 most recent rooms, newest first, without duplicates', () => {
    const { record } = useRecentRooms.getState();
    for (const [i, code] of [
      'AAAA22',
      'BBBB22',
      'CCCC22',
      'DDDD22',
      'EEEE22',
      'FFFF22',
    ].entries()) {
      record(row(code, 'Värd', T0 + i));
    }
    record(row('CCCC22', 'Ny värd', T0 + 10));
    const codes = useRecentRooms.getState().rooms.map((r) => r.code);
    expect(codes).toEqual(['CCCC22', 'FFFF22', 'EEEE22', 'DDDD22', 'BBBB22']);
    expect(codes).toHaveLength(RECENT_MAX);
    expect(useRecentRooms.getState().rooms[0]?.hostName).toBe('Ny värd');
  });

  it('records the room I am in, with the host nickname', async () => {
    const stop = startRecentRoomsSync(() => T0);
    await act(async () => useRoom.getState().receiveSnapshot(BASE_SNAPSHOT));
    const host = BASE_SNAPSHOT.players.find((p) => p.userId === BASE_SNAPSHOT.room.hostId);
    expect(useRecentRooms.getState().rooms).toEqual([
      { code: BASE_SNAPSHOT.room.code, hostName: host?.nickname ?? '', at: T0 },
    ]);
    await act(async () => useRoom.getState().receiveSnapshot(BASE_SNAPSHOT));
    expect(useRecentRooms.getState().rooms).toHaveLength(1);
    stop();
    useRoom.getState().leave();
  });

  it('records a room whose host has left without a name', async () => {
    const stop = startRecentRoomsSync(() => T0);
    const orphan = {
      ...BASE_SNAPSHOT,
      room: { ...BASE_SNAPSHOT.room, hostId: '00000000-0000-4000-8000-00000000dead' },
    };
    await act(async () => useRoom.getState().receiveSnapshot(orphan));
    expect(useRecentRooms.getState().rooms[0]?.hostName).toBe('');
    stop();
    useRoom.getState().leave();
  });
});

describe('RecentRooms (AC2, AC3)', () => {
  it('shows just the code when the host name is unknown', async () => {
    useRecentRooms.setState({ rooms: [row('KX7P2M', '')] });
    serve({ KX7P2M: true });
    await render(<RecentRooms now={() => T0} />);
    expect(await screen.findByText('KX7P2M')).toBeOnTheScreen();
  });

  it('is hidden without recent rooms and asks nothing', async () => {
    serve({});
    await render(<RecentRooms now={() => T0} />);
    expect(screen.queryByText('Senaste rum')).toBeNull();
    expect(asked).toEqual([]);
  });

  it('shows only rooms that are still open, drops closed ones and rejoins on tap', async () => {
    useRecentRooms.setState({ rooms: [row('KX7P2M', 'Familjen'), row('ZZZZ22', 'Stängt')] });
    serve({ KX7P2M: true });
    await render(<RecentRooms now={() => T0} />);
    expect(await screen.findByText('Senaste rum')).toBeOnTheScreen();
    expect(asked).toEqual([{ codes: ['KX7P2M', 'ZZZZ22'] }]);
    expect(screen.queryByText(/ZZZZ22/)).toBeNull();
    expect(useRecentRooms.getState().rooms.map((r) => r.code)).toEqual(['KX7P2M']);
    await fireEvent.press(
      screen.getByRole('button', { name: 'Gå med i rum KX7P2M, värd Familjen' }),
    );
    expect(router.push).toHaveBeenCalledWith({ pathname: '/r/[code]', params: { code: 'KX7P2M' } });
  });

  it('reuses a recent check instead of calling again (20 calls per hour)', async () => {
    useRecentRooms.setState({ rooms: [row('KX7P2M', 'Familjen')] });
    serve({ KX7P2M: true });
    await render(<RecentRooms now={() => T0} />);
    await screen.findByText('Senaste rum');
    await render(<RecentRooms now={() => T0 + RECENT_CHECK_MS - 1} />);
    expect(screen.getByText('Senaste rum')).toBeOnTheScreen();
    expect(asked).toHaveLength(1);
    await render(<RecentRooms now={() => T0 + RECENT_CHECK_MS} />);
    await screen.findByText('Senaste rum');
    expect(asked).toHaveLength(2);
  });

  it('stays hidden when the check fails or the phone is offline', async () => {
    useRecentRooms.setState({ rooms: [row('KX7P2M', 'Familjen')] });
    fakeSupabase({
      room_status: () => {
        throw rpcFailure('rate_limited');
      },
    });
    await render(<RecentRooms now={() => T0} />);
    await act(async () => undefined);
    expect(screen.queryByText('Senaste rum')).toBeNull();
    expect(useRecentRooms.getState().rooms).toHaveLength(1);

    serve({ KX7P2M: true });
    await act(async () => useConnectivity.setState({ online: false }));
    await render(<RecentRooms now={() => T0} />);
    await act(async () => undefined);
    expect(asked).toEqual([]);
  });
});
