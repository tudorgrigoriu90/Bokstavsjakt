import { randomUUID } from 'node:crypto';
import { openTestDb } from './helpers/testdb';
import type { TestDb } from './helpers/testdb';

let db: TestDb;
let host: string;
let member: string;
let outsider: string;
let roomId: string;

beforeAll(async () => {
  db = await openTestDb();
  host = await db.createUser({ nickname: 'Värd' });
  member = await db.createUser({ nickname: 'Gäst' });
  outsider = await db.createUser();
  const s = await db.rpc<{ room: { id: string } }>(host, 'create_room', {
    settings: {},
    password: 'hemlig',
  });
  roomId = s.room.id;
  await db.sql(
    `insert into room_players (room_id, user_id, nickname, avatar) values ($1, $2, 'Gäst', 'av02')`,
    [roomId, member],
  );
});
afterAll(async () => {
  await db.close();
});

/** The realtime envelope of docs/API.md §4, checked strictly (unknown keys fail). */
function assertEnvelope(m: unknown): void {
  expect(Object.keys(m as object).sort()).toEqual(['payload', 'roomId', 'stateVersion', 'type']);
  const e = m as { type: unknown; roomId: unknown; stateVersion: unknown };
  expect(typeof e.type).toBe('string');
  expect(e.roomId).toBe(roomId);
  expect(Number.isInteger(e.stateVersion)).toBe(true);
}

describe('get_room_snapshot', () => {
  it('returns the full snapshot for a member, with serverNow and no password hash', async () => {
    const s = await db.rpc<Record<string, unknown>>(member, 'get_room_snapshot', { roomId });
    expect(Object.keys(s).sort()).toEqual([
      'me',
      'players',
      'protocolVersion',
      'results',
      'room',
      'round',
      'serverNow',
    ]);
    expect(s.me).toEqual({
      userId: member,
      submitted: false,
      reviewDoneForCurrent: false,
      isHost: false,
    });
    expect(s.room).toMatchObject({ id: roomId, hostId: host, hasPassword: true, stateVersion: 1 });
    expect((s.players as { nickname: string }[]).map((p) => p.nickname)).toEqual(['Värd', 'Gäst']);
    expect(JSON.stringify(s)).not.toMatch(/hemlig|\$2a\$|password_hash/);
  });

  it('is time-consistent: serverNow follows the server clock', async () => {
    db.clock.set('2026-12-02T08:00:00Z');
    const s = await db.rpc<{ serverNow: string }>(host, 'get_room_snapshot', { roomId });
    expect(s.serverNow).toBe('2026-12-02T08:00:00.000Z');
    db.clock.reset();
  });

  it('non-members, unknown rooms and players who left → not_member', async () => {
    expect((await db.rpcError(outsider, 'get_room_snapshot', { roomId })).code).toBe('not_member');
    expect((await db.rpcError(host, 'get_room_snapshot', { roomId: randomUUID() })).code).toBe(
      'not_member',
    );
    await db.sql('update room_players set left_at = now() where user_id = $1', [member]);
    expect((await db.rpcError(member, 'get_room_snapshot', { roomId })).code).toBe('not_member');
    await db.sql('update room_players set left_at = null where user_id = $1', [member]);
  });

  it('strict payload → invalid_payload', async () => {
    for (const p of [{}, { roomId: 'nope' }, { roomId, extra: 1 }, { roomId: 5 }]) {
      expect((await db.rpcError(host, 'get_room_snapshot', p)).code).toBe('invalid_payload');
    }
  });
});

describe('bj.broadcast / bj.publish_state', () => {
  it('state_changed: version + 1, envelope on the private room topic, snapshot minus me', async () => {
    await db.clearBroadcasts();
    await db.sql('select bj.publish_state($1)', [roomId]);
    const [m, ...rest] = await db.broadcasts();
    expect(rest).toEqual([]);
    expect(m).toMatchObject({ topic: `room:${roomId}`, event: 'state_changed', private: true });
    assertEnvelope(m?.payload);
    expect(m?.payload).toMatchObject({ type: 'state_changed', stateVersion: 2 });
    const snap = m?.payload.payload as Record<string, unknown>;
    expect(snap.me).toBeUndefined();
    expect(snap.room).toMatchObject({ stateVersion: 2 });
    expect(JSON.stringify(snap)).not.toMatch(/\$2a\$/);
    const s = await db.rpc<{ room: { stateVersion: number } }>(host, 'get_room_snapshot', {
      roomId,
    });
    expect(s.room.stateVersion).toBe(2);
  });

  it('other events carry the current version without bumping it', async () => {
    await db.clearBroadcasts();
    await db.sql(
      `select bj.broadcast($1, 'reaction', jsonb_build_object('userId', $2::text, 'emoji', '🎉'))`,
      [roomId, member],
    );
    const [m] = await db.broadcasts(`room:${roomId}`);
    assertEnvelope(m?.payload);
    expect(m?.payload).toEqual({
      type: 'reaction',
      roomId,
      stateVersion: 2,
      payload: { userId: member, emoji: '🎉' },
    });
  });

  it('only members may receive a room topic (RLS on realtime.messages)', async () => {
    const read = (uid: string, topic: string) =>
      db.asUser(uid, async (q) => {
        await q(`select set_config('realtime.topic', $1, true)`, [topic]);
        return (await q('select id from realtime.messages')).length;
      });
    expect(await read(member, `room:${roomId}`)).toBeGreaterThan(0);
    expect(await read(outsider, `room:${roomId}`)).toBe(0);
    expect(await read(member, 'room:not-a-uuid')).toBe(0);
    expect(await read(member, '')).toBe(0);
  });
});

describe('shared room helpers', () => {
  it('bj.lock_room → room_not_found for unknown ids', async () => {
    await expect(db.sql('select bj.lock_room($1)', [randomUUID()])).rejects.toThrow(
      'room_not_found',
    );
    expect(await db.sql('select (bj.lock_room($1)).id', [roomId])).toEqual([{ id: roomId }]);
  });

  it('bj.is_stale compares expectedVersion with the room (NFR-REL-3)', async () => {
    const stale = async (p: object) =>
      (
        await db.sql<{ s: boolean }>(
          'select bj.is_stale($1::jsonb, r) as s from rooms r where id = $2',
          [JSON.stringify(p), roomId],
        )
      )[0]?.s;
    expect(await stale({})).toBe(false);
    expect(await stale({ expectedVersion: 2 })).toBe(false);
    expect(await stale({ expectedVersion: 1 })).toBe(true);
    await expect(stale({ expectedVersion: '2' })).rejects.toThrow('invalid_payload');
  });
});
