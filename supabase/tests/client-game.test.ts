/**
 * BJ-403 · Client against the harness: two clients built from the app's own connection code
 * (`connectRoom`, the room reducers, `phaseDeadline`, `toApiError`) play a whole game against the
 * migrated database, on a virtual clock that runs well past `reconnectSeconds` (300 s). Every
 * request is checked with the protocol request schema and every answer with the response schema
 * (TestDb.rpc), so a contract break between app and server, like APP-1 (the app never sent the
 * heartbeat), fails here instead of on two phones.
 */
import { randomUUID } from 'node:crypto';
import {
  RPC,
  type RealtimeEvent,
  type RoomSnapshot,
  type RpcName,
  type RpcResponse,
} from '@bokstavsjakt/protocol';
import { toApiError, type ApiErrorCode } from '../../app/src/api/errors';
import {
  connectRoom,
  type ConnectionStatus,
  type RoomConnection,
  type RoomConnectionDeps,
} from '../../app/src/realtime/roomConnection';
import { phaseDeadline } from '../../app/src/realtime/phase';
import {
  applyEvent,
  applySnapshot,
  initRoom,
  type RoomData,
} from '../../app/src/realtime/roomReducer';
import { openTestDb } from './helpers/testdb';
import type { TestDb } from './helpers/testdb';

let db: TestDb;
beforeAll(async () => {
  db = await openTestDb();
});
afterAll(async () => {
  await db.close();
});
afterEach(() => db.clock.reset());

const T0 = Date.parse('2026-12-11T18:00:00Z');
/** The app waits this long past a deadline (ADVANCE_SLACK_MS) and guests a little more (BJ-402). */
const HOST_SLACK_MS = 300;
const GUEST_SLACK_MS = 1300;
const SWEEP_MS = 60_000;

/** Virtual time: the harness clock and the clients' local clock are the same. */
class World {
  nowMs = T0;
  private timers: { due: number; fn: () => void; live: boolean }[] = [];
  private pending = new Set<Promise<unknown>>();

  setNow(ms: number): void {
    this.nowMs = ms;
    db.clock.set(new Date(ms));
  }

  schedule = (fn: () => void, ms: number): (() => void) => {
    const timer = { due: this.nowMs + ms, fn, live: true };
    this.timers.push(timer);
    return () => {
      timer.live = false;
    };
  };

  nextTimer(): number | null {
    const due = this.timers.filter((t) => t.live).map((t) => t.due);
    return due.length ? Math.min(...due) : null;
  }

  runDueTimers(): void {
    const due = this.timers.filter((t) => t.live && t.due <= this.nowMs);
    this.timers = this.timers.filter((t) => t.live && t.due > this.nowMs);
    for (const t of due.sort((a, b) => a.due - b.due)) t.fn();
  }

  track<T>(p: Promise<T>): Promise<T> {
    this.pending.add(p);
    const done = () => this.pending.delete(p);
    p.then(done, done);
    return p;
  }

  /** Waits until every request the clients started (and those they started in turn) is done. */
  async settle(): Promise<void> {
    for (;;) {
      await new Promise((r) => setImmediate(r));
      if (this.pending.size === 0) return;
      await Promise.allSettled([...this.pending]);
    }
  }
}

interface Client {
  uid: string;
  host: boolean;
  data: RoomData | null;
  status: ConnectionStatus | 'idle';
  error: ApiErrorCode | null;
  beats: number;
  conn: RoomConnection | null;
  channel: { topic: string; onMessage: (data: unknown) => void } | null;
  lastMessageId: number;
  submitted: Set<string>;
  reviewed: Set<string>;
  advancedFrom: number | null;
}

/** `callRpc` without supabase-js: the same request check, the same error mapping. */
async function call<N extends RpcName>(
  world: World,
  c: Client,
  name: N,
  payload: unknown,
): Promise<RpcResponse<N>> {
  const request = RPC[name].request.parse(payload);
  return world.track(
    db.rpc(c.uid, name, request).catch((e: { message: string; detail?: string }) => {
      throw toApiError({ message: e.message, details: e.detail ?? null });
    }),
  ) as Promise<RpcResponse<N>>;
}

function receive(world: World, c: Client, snapshot: RoomSnapshot): void {
  c.data = c.data ? applySnapshot(c.data, snapshot, world.nowMs) : initRoom(snapshot, world.nowMs);
}

function newClient(uid: string, host: boolean): Client {
  return {
    uid,
    host,
    data: null,
    status: 'idle',
    error: null,
    beats: 0,
    conn: null,
    channel: null,
    lastMessageId: 0,
    submitted: new Set(),
    reviewed: new Set(),
    advancedFrom: null,
  };
}

/** Opens the room connection the way `openRoomConnection` in the room store does. */
function connect(
  world: World,
  c: Client,
  roomId: string,
  overrides: Partial<RoomConnectionDeps> = {},
): void {
  c.conn = connectRoom({
    roomId,
    openChannel: (topic) => ({
      subscribe: (onMessage, onStatus) => {
        c.channel = { topic, onMessage };
        world.schedule(() => onStatus('SUBSCRIBED'), 0);
      },
      close: () => {
        c.channel = null;
      },
    }),
    fetchSnapshot: (id) => call(world, c, 'get_room_snapshot', { roomId: id }),
    heartbeat: async (id) => {
      c.beats += 1;
      return call(world, c, 'heartbeat', { roomId: id });
    },
    knownVersion: () => c.data?.snapshot.room.stateVersion ?? null,
    onSnapshot: (s) => receive(world, c, s),
    onEvent: (e: RealtimeEvent) => {
      if (!c.data) return false;
      const result = applyEvent(c.data, e, world.nowMs);
      c.data = result.data;
      return result.resync;
    },
    onStatus: (status, error) => {
      c.status = status;
      c.error = error ?? null;
    },
    schedule: world.schedule,
    delay: () => 1000,
    ...overrides,
  });
}

/** Delivers the broadcasts each client has not seen yet (the Realtime shim stores them). */
async function deliver(c: Client): Promise<void> {
  if (!c.channel) return;
  const { topic, onMessage } = c.channel;
  for (const m of await db.broadcasts(topic)) {
    if (m.id <= c.lastMessageId) continue;
    c.lastMessageId = m.id;
    onMessage(m.payload);
  }
}

/** What the app's screens do on their own: submit at COLLECTING, review, auto-advance. */
async function act(world: World, c: Client): Promise<void> {
  if (!c.data || c.status === 'gone') return;
  const snap = c.data.snapshot;
  const { id: roomId, state, stateVersion } = snap.room;
  const round = snap.round;
  try {
    if (round && state === 'COLLECTING') {
      if (!c.submitted.has(round.id)) {
        c.submitted.add(round.id);
        const answers = round.categories.map(() => `${round.letter}${c.host ? 'ala' : 'ola'}`);
        await call(world, c, 'submit_answers', {
          roomId,
          roundId: round.id,
          answers,
          idempotencyKey: randomUUID(),
        });
      }
    }
    if (round && state === 'VALIDATING' && round.reviewCategoryIndex !== null) {
      const key = `${round.id}:${round.reviewCategoryIndex}`;
      if (!c.reviewed.has(key)) {
        c.reviewed.add(key);
        const ref = { roomId, roundId: round.id, categoryIndex: round.reviewCategoryIndex };
        await call(world, c, 'get_review', ref);
        await call(world, c, 'submit_reviews', { ...ref, reportedUserIds: [] });
      }
    }
    const deadline = phaseDeadline(snap);
    const slack = c.host ? HOST_SLACK_MS : GUEST_SLACK_MS;
    if (
      deadline &&
      world.nowMs >= Date.parse(deadline) + slack &&
      c.advancedFrom !== stateVersion
    ) {
      const next = await call(world, c, 'advance_room', { roomId, expectedVersion: stateVersion });
      receive(world, c, next);
      if (next.room.stateVersion !== stateVersion) c.advancedFrom = stateVersion;
    }
  } catch (err) {
    // The screens show a toast and carry on; the connection decides whether the room is gone.
    c.error = toApiError(err).code;
  }
}

interface Outcome {
  host: Client;
  guest: Client;
  roomId: string;
  elapsedMs: number;
}

/** Plays a 2-round game (180 s answering, 10 s per review screen) until both see GAME_OVER. */
async function playGame(overrides: Partial<RoomConnectionDeps> = {}): Promise<Outcome> {
  const world = new World();
  world.setNow(T0);
  const [defaults] = await db.sql<{ s: Record<string, unknown> }>(
    `select bj.default_settings('sv') as s`,
  );
  const settings = { ...defaults?.s, rounds: 2, timePreset: 'mycket_lugn', reviewTimer: 10 };

  const host = newClient(await db.createUser({ nickname: 'Värd' }), true);
  const guest = newClient(await db.createUser({ nickname: 'Gäst' }), false);
  receive(world, host, await call(world, host, 'create_room', { settings }));
  const room = (host.data as RoomData).snapshot.room;
  connect(world, host, room.id, overrides);
  receive(world, guest, await call(world, guest, 'join_room', { code: room.code }));
  connect(world, guest, room.id, overrides);
  await world.settle();
  world.runDueTimers();
  await world.settle();

  // The lobby screen: the host starts with the version it shows (BJ-400).
  world.setNow(T0 + 5000);
  await deliver(host);
  const version = (host.data as RoomData).snapshot.room.stateVersion;
  receive(
    world,
    host,
    await call(world, host, 'start_game', { roomId: room.id, expectedVersion: version }),
  );

  let nextSweep = T0 + SWEEP_MS;
  const limit = T0 + 30 * 60_000;
  const clients = [host, guest];
  const over = () => clients.every((c) => c.data?.snapshot.room.state === 'GAME_OVER');
  const ended = () => clients.every((c) => c.status === 'gone');
  while (!over() && !ended() && world.nowMs < limit) {
    for (let pass = 0; pass < 3; pass++) {
      for (const c of clients) await deliver(c);
      for (const c of clients) await act(world, c);
      await world.settle();
    }
    // Jump to the next thing that happens: a client timer, a phase deadline, or the cron sweep.
    const candidates = [nextSweep, world.nextTimer() ?? Infinity];
    for (const c of clients) {
      const d = c.data ? phaseDeadline(c.data.snapshot) : null;
      if (d) candidates.push(Date.parse(d) + (c.host ? HOST_SLACK_MS : GUEST_SLACK_MS));
    }
    const next = Math.max(world.nowMs + 1, Math.min(...candidates));
    world.setNow(next);
    world.runDueTimers();
    await world.settle();
    if (world.nowMs >= nextSweep) {
      await db.sql('select bj.sweep_rooms()');
      nextSweep += SWEEP_MS;
    }
  }
  for (const c of clients) await deliver(c);
  for (const c of clients) c.conn?.close();
  return { host, guest, roomId: room.id, elapsedMs: world.nowMs - T0 };
}

describe('a full game, app connection code against the database (BJ-403)', () => {
  it('two clients play two rounds past 300 s and both reach the podium in the room', async () => {
    const { host, guest, roomId, elapsedMs } = await playGame();

    expect(elapsedMs).toBeGreaterThan(300_000);
    for (const c of [host, guest]) {
      expect(c.status).toBe('live');
      expect(c.data?.snapshot.room.state).toBe('GAME_OVER');
      expect(c.data?.snapshot.room.hostId).toBe(host.uid);
      // One beat at once, then every 10 s (docs/API.md §3).
      expect(c.beats).toBeGreaterThanOrEqual(Math.floor(elapsedMs / 10_000) - 2);
      expect(c.reviewed.size).toBe(16);
    }
    const players = await db.sql<{ user_id: string; left: boolean; score_total: number }>(
      `select user_id, left_at is not null as left, score_total from room_players
        where room_id = $1 order by joined_at`,
      [roomId],
    );
    expect(players.map((p) => [p.user_id, p.left])).toEqual([
      [host.uid, false],
      [guest.uid, false],
    ]);
    // Both clients show the server's final scores.
    for (const c of [host, guest]) {
      const shown = Object.fromEntries(
        (c.data?.snapshot.players ?? []).map((p) => [p.userId, p.scoreTotal]),
      );
      expect(shown).toEqual(Object.fromEntries(players.map((p) => [p.user_id, p.score_total])));
    }
  });

  it('control: the same game without the heartbeat loses its players after 300 s', async () => {
    const { host, guest, roomId } = await playGame({
      heartbeat: async () => ({ stateVersion: 0 }),
    });

    const [row] = await db.sql<{ state: string; gone: number }>(
      `select r.state, (select count(*)::int from room_players p
                         where p.room_id = r.id and p.left_at is not null) as gone
         from rooms r where r.id = $1`,
      [roomId],
    );
    expect(row?.gone).toBeGreaterThan(0);
    expect(
      [host, guest].some((c) => c.data?.snapshot.room.state !== 'GAME_OVER' || c.status === 'gone'),
    ).toBe(true);
  });
});
