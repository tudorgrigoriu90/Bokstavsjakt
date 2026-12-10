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

const V = BASE_SNAPSHOT.room.stateVersion;
const BEAT_MS = 10_000;
const beatAnswer = (stateVersion = V) => ({ stateVersion, serverNow: BASE_SNAPSHOT.serverNow });

interface Timer {
  fn: () => void;
  ms: number;
  cancelled: boolean;
}

function setup(over: Partial<RoomConnectionDeps> = {}) {
  const channels: FakeChannel[] = [];
  // Reconnect / retry timers and heartbeat timers are kept apart, so each can be run on its own.
  const timers: Timer[] = [];
  const beats: Timer[] = [];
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
    heartbeat: jest.fn(async (_roomId: string) => beatAnswer()),
    knownVersion: jest.fn((): number | null => V),
    heartbeatMs: BEAT_MS,
    schedule: (fn: () => void, ms: number) => {
      const t = { fn, ms, cancelled: false };
      (ms === BEAT_MS ? beats : timers).push(t);
      return () => {
        t.cancelled = true;
      };
    },
    delay: (attempt: number) => attempt * 1000,
    ...over,
  };
  const conn = connectRoom(deps);
  const last = () => channels.at(-1) as FakeChannel;
  const run = async (list: Timer[]) => {
    const due = list.splice(0).filter((t) => !t.cancelled);
    for (const t of due) t.fn();
    await flush();
  };
  const runTimers = () => run(timers);
  const runBeats = () => run(beats);
  return { conn, deps, channels, timers, beats, statuses, last, runTimers, runBeats };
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
    // BJ-379: a key a newer server adds is dropped, not a reason to lose the event.
    s.last().onMessage({ ...ev, extra: 1 });
    expect(s.deps.onEvent).toHaveBeenLastCalledWith(ev);
    s.last().onMessage({ type: 'chat', roomId: ROOM_ID, stateVersion: 12, payload: { text: 'x' } });
    s.last().onMessage({ ...ev, type: 'confetti' });
    s.last().onMessage('garbage');
    expect(s.deps.onEvent).toHaveBeenCalledTimes(2);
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

describe('connectRoom heartbeat (BJ-363)', () => {
  it('beats at once and then every 10 s, whatever the channel does', async () => {
    const s = setup();
    await flush();
    expect(s.deps.heartbeat).toHaveBeenCalledTimes(1);
    expect(s.deps.heartbeat).toHaveBeenCalledWith(ROOM_ID);
    expect(s.beats.map((t) => t.ms)).toEqual([BEAT_MS]);
    await s.runBeats();
    expect(s.deps.heartbeat).toHaveBeenCalledTimes(2);
    // A dropped channel does not stop the beat: presence is an HTTP call.
    s.last().onStatus('CHANNEL_ERROR');
    await s.runBeats();
    expect(s.deps.heartbeat).toHaveBeenCalledTimes(3);
    expect(s.beats).toHaveLength(1);
  });

  it('fetches a snapshot when the server is ahead of the version we hold', async () => {
    const heartbeat = jest
      .fn<Promise<{ stateVersion: number; serverNow: string }>, [string]>()
      .mockResolvedValueOnce(beatAnswer(V))
      .mockResolvedValueOnce(beatAnswer(V + 2))
      .mockResolvedValue(beatAnswer(V - 1));
    const s = setup({ heartbeat });
    await flush();
    expect(s.deps.fetchSnapshot).not.toHaveBeenCalled();
    await s.runBeats();
    expect(s.deps.fetchSnapshot).toHaveBeenCalledTimes(1);
    // An older answer (it raced a broadcast) changes nothing.
    await s.runBeats();
    expect(s.deps.fetchSnapshot).toHaveBeenCalledTimes(1);
  });

  it('does not compare versions before the first snapshot', async () => {
    const s = setup({
      heartbeat: jest.fn(async () => beatAnswer(V + 5)),
      knownVersion: () => null,
    });
    await flush();
    expect(s.deps.fetchSnapshot).not.toHaveBeenCalled();
    expect(s.beats).toHaveLength(1);
  });

  it('keeps beating after a failure that is not final', async () => {
    const heartbeat = jest
      .fn<Promise<{ stateVersion: number; serverNow: string }>, [string]>()
      .mockRejectedValueOnce(new ApiError('network'))
      .mockRejectedValueOnce(new RpcFailure('rate_limited'))
      .mockResolvedValue(beatAnswer());
    const s = setup({ heartbeat });
    await flush();
    expect(s.statuses).toEqual(['connecting']);
    await s.runBeats();
    await s.runBeats();
    expect(heartbeat).toHaveBeenCalledTimes(3);
    expect(s.statuses).toEqual(['connecting']);
    expect(s.beats).toHaveLength(1);
  });

  it.each(['not_member', 'room_closed'])('stops for good when the beat says %s', async (code) => {
    const s = setup({ heartbeat: jest.fn(async () => Promise.reject(new RpcFailure(code))) });
    await flush();
    expect(s.statuses.at(-1)).toBe(`gone:${code}`);
    expect(s.last().closed).toBe(true);
    expect(s.beats).toHaveLength(0);
    s.conn.resume();
    await flush();
    expect(s.deps.heartbeat).toHaveBeenCalledTimes(1);
  });

  it('pause stops the beat; resume beats at once and resyncs', async () => {
    const s = setup();
    await flush();
    s.conn.pause();
    expect(s.beats[0]?.cancelled).toBe(true);
    await s.runBeats();
    expect(s.deps.heartbeat).toHaveBeenCalledTimes(1);
    s.conn.resume();
    await flush();
    expect(s.deps.heartbeat).toHaveBeenCalledTimes(2);
    expect(s.deps.fetchSnapshot).toHaveBeenCalledTimes(1);
    expect(s.beats.map((t) => t.cancelled)).toEqual([false]);
  });

  it('never runs two beats at once and schedules nothing while paused', async () => {
    let resolve: (v: { stateVersion: number; serverNow: string }) => void = () => undefined;
    const heartbeat = jest.fn(
      () =>
        new Promise<{ stateVersion: number; serverNow: string }>((r) => {
          resolve = r;
        }),
    );
    const s = setup({ heartbeat });
    s.conn.resume();
    expect(heartbeat).toHaveBeenCalledTimes(1);
    s.conn.pause();
    resolve(beatAnswer());
    await flush();
    expect(s.beats).toHaveLength(0);
    s.conn.resume();
    expect(heartbeat).toHaveBeenCalledTimes(2);
  });

  it('close cancels the next beat and ignores one in flight', async () => {
    const s = setup();
    await flush();
    s.conn.close();
    expect(s.beats[0]?.cancelled).toBe(true);
    let resolve: (v: { stateVersion: number; serverNow: string }) => void = () => undefined;
    const t = setup({
      heartbeat: jest.fn(
        () =>
          new Promise<{ stateVersion: number; serverNow: string }>((r) => {
            resolve = r;
          }),
      ),
    });
    t.conn.close();
    resolve(beatAnswer(V + 9));
    await flush();
    expect(t.deps.fetchSnapshot).not.toHaveBeenCalled();
    expect(t.beats).toHaveLength(0);
  });

  it('beats every 10 s by default (docs/API.md §3)', async () => {
    jest.useFakeTimers();
    try {
      const s = setup({ schedule: undefined, heartbeatMs: undefined });
      await jest.advanceTimersByTimeAsync(9_999);
      expect(s.deps.heartbeat).toHaveBeenCalledTimes(1);
      await jest.advanceTimersByTimeAsync(1);
      expect(s.deps.heartbeat).toHaveBeenCalledTimes(2);
      s.conn.close();
    } finally {
      jest.useRealTimers();
    }
  });
});
