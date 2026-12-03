import type { RoomSnapshot } from '@bokstavsjakt/protocol';

import { RpcFailure } from '../../test/utils';
import { BASE_SNAPSHOT, OTHER, ROOM_ID, roomEvent } from '../../test/room';
import { ApiError } from '../api/errors';
import { connectRoom, type ChannelStatus, type RoomConnectionDeps } from './roomConnection';

class FakeChannel {
  onMessage: (data: unknown) => void = () => undefined;
  onStatus: (s: ChannelStatus) => void = () => undefined;
  closed = false;
  constructor(readonly topic: string) {}
  subscribe(onMessage: (d: unknown) => void, onStatus: (s: ChannelStatus) => void) {
    this.onMessage = onMessage;
    this.onStatus = onStatus;
  }
  close() {
    this.closed = true;
  }
}

function setup(over: Partial<RoomConnectionDeps> = {}) {
  const channels: FakeChannel[] = [];
  const timers: { fn: () => void; ms: number; cancelled: boolean }[] = [];
  const statuses: string[] = [];
  const deps = {
    roomId: ROOM_ID,
    openChannel: jest.fn((topic: string) => {
      const ch = new FakeChannel(topic);
      channels.push(ch);
      return ch;
    }),
    fetchSnapshot: jest.fn<Promise<RoomSnapshot>, [string]>(async () => BASE_SNAPSHOT),
    onSnapshot: jest.fn(),
    onEvent: jest.fn(() => false),
    onStatus: jest.fn((s: string, e?: string) => void statuses.push(e ? `${s}:${e}` : s)),
    onInvalid: jest.fn(),
    schedule: (fn: () => void, ms: number) => {
      const t = { fn, ms, cancelled: false };
      timers.push(t);
      return () => {
        t.cancelled = true;
      };
    },
    delay: (attempt: number) => attempt * 1000,
    ...over,
  };
  const conn = connectRoom(deps);
  const last = () => channels.at(-1) as FakeChannel;
  const runTimers = async () => {
    const due = timers.splice(0).filter((t) => !t.cancelled);
    for (const t of due) t.fn();
    await flush();
  };
  return { conn, deps, channels, timers, statuses, last, runTimers };
}

const flush = () => new Promise((r) => setImmediate(r));

describe('connectRoom (BJ-159)', () => {
  it('subscribes to room:<id> and loads the snapshot once subscribed', async () => {
    const s = setup();
    expect(s.last().topic).toBe(`room:${ROOM_ID}`);
    expect(s.deps.fetchSnapshot).not.toHaveBeenCalled();
    s.last().onStatus('SUBSCRIBED');
    await flush();
    expect(s.deps.fetchSnapshot).toHaveBeenCalledWith(ROOM_ID);
    expect(s.deps.onSnapshot).toHaveBeenCalledWith(BASE_SNAPSHOT);
    expect(s.statuses).toEqual(['connecting', 'live']);
  });

  it('passes valid events on and drops invalid ones (AC1)', async () => {
    const s = setup();
    const ev = roomEvent('reaction', 12, { userId: OTHER, emoji: '🎉' });
    s.last().onMessage(ev);
    expect(s.deps.onEvent).toHaveBeenCalledWith(ev);
    s.last().onMessage({ ...ev, extra: 1 });
    s.last().onMessage({ type: 'chat', roomId: ROOM_ID, stateVersion: 12, payload: { text: 'x' } });
    s.last().onMessage('garbage');
    expect(s.deps.onEvent).toHaveBeenCalledTimes(1);
    expect(s.deps.onInvalid).toHaveBeenCalledTimes(3);
  });

  it('fetches a snapshot when an event reveals a gap (AC2)', async () => {
    const s = setup({ onEvent: jest.fn(() => true) });
    s.last().onMessage(roomEvent('reaction', 20, { userId: OTHER, emoji: '🎉' }));
    await flush();
    expect(s.deps.fetchSnapshot).toHaveBeenCalledTimes(1);
  });

  it('coalesces overlapping snapshot requests', async () => {
    let resolve: (v: RoomSnapshot) => void = () => undefined;
    const s = setup({
      fetchSnapshot: jest.fn(
        () =>
          new Promise<RoomSnapshot>((r) => {
            resolve = r;
          }),
      ),
    });
    s.conn.resync();
    s.conn.resync();
    s.conn.resync();
    expect(s.deps.fetchSnapshot).toHaveBeenCalledTimes(1);
    resolve(BASE_SNAPSHOT);
    await flush();
    expect(s.deps.fetchSnapshot).toHaveBeenCalledTimes(2);
    resolve(BASE_SNAPSHOT);
    await flush();
    expect(s.deps.fetchSnapshot).toHaveBeenCalledTimes(2);
  });

  it.each<ChannelStatus>(['CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED'])(
    'reconnects with backoff after %s and refetches the snapshot (AC3)',
    async (status) => {
      const s = setup();
      s.last().onStatus('SUBSCRIBED');
      await flush();
      const first = s.last();
      first.onStatus(status);
      expect(first.closed).toBe(true);
      expect(s.statuses.at(-1)).toBe('reconnecting');
      expect(s.timers.map((t) => t.ms)).toEqual([1000]);
      // A late message on the dead channel is ignored.
      first.onMessage(roomEvent('reaction', 12, { userId: OTHER, emoji: '🎉' }));
      expect(s.deps.onEvent).not.toHaveBeenCalled();
      await s.runTimers();
      expect(s.channels).toHaveLength(2);
      s.last().onStatus('TIMED_OUT');
      expect(s.timers.map((t) => t.ms)).toEqual([2000]);
      await s.runTimers();
      s.last().onStatus('SUBSCRIBED');
      await flush();
      expect(s.deps.fetchSnapshot).toHaveBeenCalledTimes(2);
      expect(s.statuses.at(-1)).toBe('live');
      // Backoff starts over after a successful sync.
      s.last().onStatus('CHANNEL_ERROR');
      expect(s.timers.map((t) => t.ms)).toEqual([1000]);
    },
  );

  it('retries a snapshot that failed for network reasons', async () => {
    const fetchSnapshot = jest
      .fn<Promise<RoomSnapshot>, [string]>()
      .mockRejectedValueOnce(new ApiError('network'))
      .mockResolvedValue(BASE_SNAPSHOT);
    const s = setup({ fetchSnapshot });
    s.last().onStatus('SUBSCRIBED');
    await flush();
    expect(s.statuses).toEqual(['connecting', 'reconnecting']);
    await s.runTimers();
    expect(fetchSnapshot).toHaveBeenCalledTimes(2);
    expect(s.statuses.at(-1)).toBe('live');
  });

  it.each(['not_member', 'room_closed'])('stops for good on %s', async (code) => {
    const s = setup({ fetchSnapshot: jest.fn(async () => Promise.reject(new RpcFailure(code))) });
    s.last().onStatus('SUBSCRIBED');
    await flush();
    expect(s.statuses.at(-1)).toBe(`gone:${code}`);
    expect(s.last().closed).toBe(true);
    s.last().onStatus('CHANNEL_ERROR');
    s.conn.resync();
    expect(s.timers).toHaveLength(0);
  });

  it('close stops everything, including a pending reconnect and in-flight snapshot', async () => {
    let resolve: (v: RoomSnapshot) => void = () => undefined;
    const s = setup({
      fetchSnapshot: jest.fn(
        () =>
          new Promise<RoomSnapshot>((r) => {
            resolve = r;
          }),
      ),
    });
    s.last().onStatus('CHANNEL_ERROR');
    s.conn.close();
    s.conn.close();
    expect(s.timers[0]?.cancelled).toBe(true);
    s.timers[0]?.fn();
    expect(s.channels).toHaveLength(1);
    const t = setup({
      fetchSnapshot: jest.fn(
        () =>
          new Promise<RoomSnapshot>((r) => {
            resolve = r;
          }),
      ),
    });
    t.conn.resync();
    t.conn.close();
    resolve(BASE_SNAPSHOT);
    await flush();
    expect(t.deps.onSnapshot).not.toHaveBeenCalled();
    expect(t.last().closed).toBe(true);
  });

  it('uses real timers and the default backoff when none are injected', () => {
    jest.useFakeTimers();
    try {
      const s = setup({ schedule: undefined, delay: undefined });
      s.last().onStatus('CHANNEL_ERROR');
      jest.advanceTimersByTime(30_000);
      expect(s.channels).toHaveLength(2);
      s.conn.close();
    } finally {
      jest.useRealTimers();
    }
  });
});
