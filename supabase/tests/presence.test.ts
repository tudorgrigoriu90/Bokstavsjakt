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

const T0 = '2026-12-02T10:00:00Z';

interface Snap {
  room: { id: string; hostId: string; state: string; stateVersion: number };
  players: { userId: string; isConnected: boolean; scoreTotal: number }[];
}

/** At T0: host A, then B and C join one second apart each. */
async function room() {
  db.clock.set(T0);
  const [a, b, c] = [await db.createUser(), await db.createUser(), await db.createUser()];
  const s = await db.rpc<Snap>(a, 'create_room', { settings: {} });
  const [{ code }] = (await db.sql<{ code: string }>('select code from rooms where id = $1', [
    s.room.id,
  ])) as [{ code: string }];
  db.clock.advance(1);
  await db.rpc(b, 'join_room', { code });
  db.clock.advance(1);
  await db.rpc(c, 'join_room', { code });
  return { a, b, c, roomId: s.room.id, code };
}

const at = (seconds: number) => db.clock.set(new Date(Date.parse(T0) + seconds * 1000));
const beat = (uid: string, roomId: string) =>
  db.rpc<{ stateVersion: number; serverNow: string }>(uid, 'heartbeat', { roomId });
const snap = (uid: string, roomId: string) => db.rpc<Snap>(uid, 'get_room_snapshot', { roomId });

describe('heartbeat', () => {
  it('returns stateVersion and serverNow, refreshes isConnected, sends no message', async () => {
    const { b, roomId } = await room();
    at(20);
    await db.clearBroadcasts();
    expect(await beat(b, roomId)).toEqual({
      stateVersion: 3,
      serverNow: '2026-12-02T10:00:20.000Z',
    });
    expect(await db.broadcasts()).toEqual([]);
    at(100);
    const s = await snap(b, roomId);
    // B beat at 20 s (connected), A and C were last seen at 0–2 s (> 90 s ago, BJ-372).
    expect(s.players.map((p) => p.isConnected)).toEqual([false, true, false]);
  });

  it('not_member for outsiders; strict payload', async () => {
    const { roomId } = await room();
    expect((await db.rpcError(await db.createUser(), 'heartbeat', { roomId })).code).toBe(
      'not_member',
    );
    expect((await db.rpcError(await db.createUser(), 'heartbeat', {})).code).toBe(
      'invalid_payload',
    );
  });
});

describe('host migration (FR-025)', () => {
  it('at 89 s nothing changes; after 90 s (BJ-372) the longest-present connected player becomes host', async () => {
    const { a, b, c, roomId } = await room();
    at(89);
    await beat(c, roomId);
    await beat(b, roomId);
    await db.clearBroadcasts();
    at(90); // host A last seen at 0 s: exactly 90 s is still not "more than 90 s"
    await beat(c, roomId);
    expect((await snap(c, roomId)).room.hostId).toBe(a);
    expect(await db.broadcasts()).toEqual([]);
    at(91);
    await beat(c, roomId);
    const s = await snap(c, roomId);
    expect(s.room.hostId).toBe(b); // B joined before C
    const msgs = await db.broadcasts(`room:${roomId}`);
    expect(msgs.map((m) => m.event)).toEqual(['state_changed']);
    expect(msgs[0]?.payload.payload).toMatchObject({ room: { hostId: b } });
  });

  it('skips players who are not connected either; keeps the host if nobody is', async () => {
    const { a, c, roomId } = await room();
    at(100);
    await beat(c, roomId); // B silent since 1 s
    expect((await snap(c, roomId)).room.hostId).toBe(c);
    // Everyone silent: the sweep keeps the host until someone is back.
    const r2 = await room();
    at(100);
    await db.sql('select bj.check_presence($1)', [r2.roomId]);
    expect((await db.sql('select host_id from rooms where id = $1', [r2.roomId]))[0]).toEqual({
      host_id: r2.a,
    });
    expect(a).not.toBe(r2.a);
  });
});

describe('reconnect window (FR-027)', () => {
  it('a player back within 5 min keeps the seat; after 5 min they are marked left', async () => {
    const { a, b, c, roomId, code } = await room();
    await db.sql('update room_players set score_total = 40 where user_id = $1', [c]);
    at(200);
    await beat(a, roomId);
    await beat(b, roomId);
    at(2 + 299); // C last seen at 2 s → 4:59 later
    await beat(a, roomId);
    await beat(b, roomId);
    expect((await snap(a, roomId)).players.map((p) => p.userId)).toContain(c);
    await db.clearBroadcasts();
    at(2 + 301); // 5:01
    await beat(a, roomId);
    const s = await snap(a, roomId);
    expect(s.players.map((p) => p.userId)).not.toContain(c);
    const msgs = await db.broadcasts(`room:${roomId}`);
    expect(msgs.map((m) => [m.event, m.payload.payload])).toEqual([
      ['player_left', { userId: c, reason: 'timeout' }],
    ]);
    expect((await db.rpcError(c, 'heartbeat', { roomId })).code).toBe('not_member');
    // Coming back later still keeps the score of the running game.
    const back = await db.rpc<Snap>(c, 'join_room', { code });
    expect(back.players.find((p) => p.userId === c)?.scoreTotal).toBe(40);
  });

  it('a room whose players all timed out closes', async () => {
    const { roomId } = await room();
    at(1000);
    expect(await db.sql('select bj.check_presence($1) as changed', [roomId])).toEqual([
      { changed: true },
    ]);
    expect(await db.sql('select state from rooms where id = $1', [roomId])).toEqual([
      { state: 'CLOSED' },
    ]);
    expect(await db.sql('select bj.check_presence($1) as changed', [roomId])).toEqual([
      { changed: false },
    ]);
  });
});

describe('leave_room', () => {
  it('a guest leaves: player_left, version + 1; repeating is a no-op', async () => {
    const { a, c, roomId } = await room();
    await db.clearBroadcasts();
    expect(await db.rpc(c, 'leave_room', { roomId })).toEqual({ ok: true });
    const msgs = await db.broadcasts(`room:${roomId}`);
    expect(msgs.map((m) => [m.event, m.payload.stateVersion, m.payload.payload])).toEqual([
      ['player_left', 4, { userId: c, reason: 'left' }],
    ]);
    expect(await db.rpc(c, 'leave_room', { roomId })).toEqual({ ok: true });
    expect(await db.broadcasts(`room:${roomId}`)).toHaveLength(1);
    expect((await snap(a, roomId)).players).toHaveLength(2);
  });

  it('the host leaves: the crown moves at once (connected player first, else anyone)', async () => {
    const { a, b, c, roomId } = await room();
    at(100);
    await beat(c, roomId);
    await db.rpc(a, 'leave_room', { roomId });
    expect((await snap(c, roomId)).room.hostId).toBe(c); // B is not connected
    await db.rpc(c, 'leave_room', { roomId });
    expect((await snap(b, roomId)).room.hostId).toBe(b); // nobody connected: B anyway
  });

  it('the last player out closes the room', async () => {
    const { a, b, c, roomId } = await room();
    for (const u of [b, c, a]) await db.rpc(u, 'leave_room', { roomId });
    expect(await db.sql('select state from rooms where id = $1', [roomId])).toEqual([
      { state: 'CLOSED' },
    ]);
  });

  it('strict payload', async () => {
    expect((await db.rpcError(await db.createUser(), 'leave_room', { roomId: 'x' })).code).toBe(
      'invalid_payload',
    );
  });
});
