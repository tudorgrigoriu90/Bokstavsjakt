import type { SupabaseClient } from '@supabase/supabase-js';
import { renderHook } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';

import { BASE_SNAPSHOT, OTHER, ROOM_ID, roomEvent, testSnapshot } from '../../test/room';
import { fakeSupabase, resetStores } from '../../test/utils';
import { setSupabaseForTests } from '../api/supabase';
import type { ChannelStatus, RoomChannel } from '../realtime/roomConnection';
import { openRoomConnection, useRoom, useRoomConnection } from './room';

afterEach(() => {
  resetStores();
  useRoom.getState().leave();
  jest.restoreAllMocks();
});

const V = BASE_SNAPSHOT.room.stateVersion;
const flush = () => new Promise((r) => setImmediate(r));

function fakeChannel() {
  const ch: {
    onMessage: (d: unknown) => void;
    onStatus: (s: ChannelStatus) => void;
    close: jest.Mock;
    subscribe: (m: (d: unknown) => void, s: (st: ChannelStatus) => void) => void;
  } = {
    onMessage: () => undefined,
    onStatus: () => undefined,
    close: jest.fn(),
    subscribe(m: (d: unknown) => void, s: (st: ChannelStatus) => void) {
      ch.onMessage = m;
      ch.onStatus = s;
    },
  };
  return ch;
}

describe('room store (BJ-159 AC5)', () => {
  it('starts from a snapshot and applies events through the reducer', () => {
    const store = useRoom.getState();
    expect(store.receiveEvent(roomEvent('reaction', V, { userId: OTHER, emoji: '🎉' }))).toBe(
      false,
    );
    store.receiveSnapshot(BASE_SNAPSHOT);
    expect(useRoom.getState().data?.snapshot).toBe(BASE_SNAPSHOT);
    expect(store.receiveEvent(roomEvent('reaction', V, { userId: OTHER, emoji: '🎉' }))).toBe(
      false,
    );
    expect(useRoom.getState().data?.reactions).toHaveLength(1);
    expect(store.receiveEvent(roomEvent('reaction', V + 3, { userId: OTHER, emoji: '🎉' }))).toBe(
      true,
    );
    store.receiveSnapshot(testSnapshot({ room: { stateVersion: V + 3 } }));
    expect(useRoom.getState().data?.snapshot.room.stateVersion).toBe(V + 3);
    expect(useRoom.getState().data?.reactions).toHaveLength(1);
  });

  it('tracks the connection status and leaves cleanly', () => {
    useRoom.getState().setStatus('gone', 'room_closed');
    expect(useRoom.getState()).toMatchObject({ status: 'gone', error: 'room_closed' });
    useRoom.getState().setStatus('live');
    expect(useRoom.getState().error).toBeNull();
    useRoom.getState().leave();
    expect(useRoom.getState()).toMatchObject({ data: null, status: 'idle' });
  });

  it('connects through get_room_snapshot and the channel', async () => {
    const fake = fakeSupabase({ get_room_snapshot: () => BASE_SNAPSHOT });
    const ch = fakeChannel();
    const conn = openRoomConnection(ROOM_ID, { openChannel: () => ch as RoomChannel });
    expect(useRoom.getState().status).toBe('connecting');
    ch.onStatus('SUBSCRIBED');
    await flush();
    expect(fake.rpc).toHaveBeenCalledWith('get_room_snapshot', { p: { roomId: ROOM_ID } });
    expect(useRoom.getState().status).toBe('live');
    ch.onMessage(roomEvent('reaction', V, { userId: OTHER, emoji: '👍' }));
    expect(useRoom.getState().data?.reactions[0]?.emoji).toBe('👍');
    conn.close();
    expect(ch.close).toHaveBeenCalled();
  });

  it('uses the Supabase channel by default', () => {
    interface Chain {
      on: () => Chain;
      subscribe: () => Chain;
    }
    const channel: Chain = { on: () => channel, subscribe: () => channel };
    const client = { channel: jest.fn(() => channel), removeChannel: jest.fn() };
    setSupabaseForTests(client as unknown as SupabaseClient);
    const conn = openRoomConnection(ROOM_ID);
    expect(client.channel).toHaveBeenCalledWith(`room:${ROOM_ID}`, { config: { private: true } });
    conn.close();
  });

  it('the hook connects while mounted and resyncs on foreground', async () => {
    const fake = fakeSupabase({ get_room_snapshot: () => BASE_SNAPSHOT });
    let listener: (s: AppStateStatus) => void = () => undefined;
    const remove = jest.fn();
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_t, fn) => {
      listener = fn as (s: AppStateStatus) => void;
      return { remove };
    });
    const ch = fakeChannel();
    const openChannel = jest.fn(() => ch as RoomChannel);
    const { rerender, unmount } = await renderHook(
      ({ id }: { id: string | null }) => useRoomConnection(id, { openChannel }),
      { initialProps: { id: null as string | null } },
    );
    expect(openChannel).not.toHaveBeenCalled();
    await rerender({ id: ROOM_ID });
    expect(openChannel).toHaveBeenCalledTimes(1);
    await flush();
    const calls = (name: string) => fake.rpc.mock.calls.filter((c) => c[0] === name).length;
    expect(calls('get_room_snapshot')).toBe(0);
    listener('background');
    listener('active');
    await flush();
    expect(calls('get_room_snapshot')).toBe(1);
    await unmount();
    expect(remove).toHaveBeenCalled();
    expect(ch.close).toHaveBeenCalled();
  });
});

describe('one room at a time (BJ-397)', () => {
  const SECOND = 'bbbbbbbb-0000-4000-8000-000000000000';
  const second = () => testSnapshot({ room: { id: SECOND } });

  it('drops snapshots of another room while a room route is open', () => {
    const store = useRoom.getState();
    store.enter(ROOM_ID);
    store.receiveSnapshot(BASE_SNAPSHOT);
    store.receiveSnapshot(second());
    expect(useRoom.getState().data?.snapshot.room.id).toBe(ROOM_ID);
  });

  it('a connection of a room that is no longer open applies nothing', async () => {
    fakeSupabase({ get_room_snapshot: () => BASE_SNAPSHOT });
    const old = fakeChannel();
    const conn = openRoomConnection(ROOM_ID, { openChannel: () => old as RoomChannel });
    useRoom.getState().enter(SECOND);
    useRoom.getState().receiveSnapshot(second());
    old.onStatus('SUBSCRIBED');
    await flush();
    old.onMessage(roomEvent('reaction', V, { userId: OTHER, emoji: '👍' }));
    expect(useRoom.getState().data?.snapshot.room.id).toBe(SECOND);
    expect(useRoom.getState().data?.reactions).toHaveLength(0);
    conn.close();
  });

  it('entering another room starts from an empty store', () => {
    useRoom.getState().enter(ROOM_ID);
    useRoom.getState().receiveSnapshot(BASE_SNAPSHOT);
    useRoom.getState().enter(SECOND);
    expect(useRoom.getState()).toMatchObject({ data: null, status: 'idle', roomId: SECOND });
  });

  it('leaving the route resets the store once the last holder leaves', async () => {
    fakeSupabase({ get_room_snapshot: () => BASE_SNAPSHOT });
    jest.spyOn(AppState, 'addEventListener').mockImplementation(() => ({ remove: jest.fn() }));
    const openChannel = () => fakeChannel() as RoomChannel;
    const a = await renderHook(() => useRoomConnection(ROOM_ID, { openChannel }));
    const b = await renderHook(() => useRoomConnection(ROOM_ID, { openChannel }));
    useRoom.getState().receiveSnapshot(BASE_SNAPSHOT);
    await b.unmount();
    expect(useRoom.getState().data?.snapshot.room.id).toBe(ROOM_ID);
    await a.unmount();
    expect(useRoom.getState()).toMatchObject({ data: null, status: 'idle', roomId: null });
    // Without an open room route (create / join), any room's snapshot is taken.
    useRoom.getState().receiveSnapshot(second());
    expect(useRoom.getState().data?.snapshot.room.id).toBe(SECOND);
  });
});

describe('room presence (BJ-363)', () => {
  const beat = (stateVersion: number) => ({ stateVersion, serverNow: BASE_SNAPSHOT.serverNow });

  it('sends heartbeat for the room as soon as it connects', async () => {
    const fake = fakeSupabase({
      get_room_snapshot: () => BASE_SNAPSHOT,
      heartbeat: () => beat(V),
    });
    const ch = fakeChannel();
    const conn = openRoomConnection(ROOM_ID, { openChannel: () => ch as RoomChannel });
    await flush();
    expect(fake.rpc).toHaveBeenCalledWith('heartbeat', { p: { roomId: ROOM_ID } });
    conn.close();
  });

  it('resyncs when a beat shows a newer version than the stored room', async () => {
    const fake = fakeSupabase({
      get_room_snapshot: () => BASE_SNAPSHOT,
      heartbeat: () => beat(V + 1),
    });
    const calls = (name: string) => fake.rpc.mock.calls.filter((c) => c[0] === name).length;
    const ch = fakeChannel();
    // No room in the store yet: nothing to compare with.
    const first = openRoomConnection(ROOM_ID, { openChannel: () => ch as RoomChannel });
    await flush();
    expect(calls('get_room_snapshot')).toBe(0);
    first.close();
    // Another room's snapshot in the store is not this room's version either.
    useRoom.getState().receiveSnapshot(testSnapshot({ room: { id: OTHER } }));
    const second = openRoomConnection(ROOM_ID, { openChannel: () => ch as RoomChannel });
    await flush();
    expect(calls('get_room_snapshot')).toBe(0);
    second.close();
    useRoom.getState().leave();
    useRoom.getState().receiveSnapshot(BASE_SNAPSHOT);
    const third = openRoomConnection(ROOM_ID, { openChannel: () => ch as RoomChannel });
    await flush();
    expect(calls('get_room_snapshot')).toBe(1);
    third.close();
  });

  it('the hook pauses the beat in the background and beats again on return', async () => {
    const fake = fakeSupabase({
      get_room_snapshot: () => BASE_SNAPSHOT,
      heartbeat: () => beat(V),
    });
    const calls = (name: string) => fake.rpc.mock.calls.filter((c) => c[0] === name).length;
    let listener: (s: AppStateStatus) => void = () => undefined;
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_t, fn) => {
      listener = fn as (s: AppStateStatus) => void;
      return { remove: jest.fn() };
    });
    const ch = fakeChannel();
    const { unmount } = await renderHook(() =>
      useRoomConnection(ROOM_ID, { openChannel: () => ch as RoomChannel }),
    );
    await flush();
    expect(calls('heartbeat')).toBe(1);
    listener('background');
    listener('active');
    await flush();
    expect(calls('heartbeat')).toBe(2);
    await unmount();
  });
});
