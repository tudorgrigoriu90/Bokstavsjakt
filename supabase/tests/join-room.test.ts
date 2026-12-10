import { openTestDb } from './helpers/testdb';
import type { TestDb } from './helpers/testdb';

let db: TestDb;
beforeAll(async () => {
  db = await openTestDb();
});
afterAll(async () => {
  await db.close();
});

interface Snap {
  room: { id: string; code: string; stateVersion: number };
  players: { userId: string; nickname: string; scoreTotal: number }[];
  me: { userId: string; isHost: boolean };
}

async function newRoom(settings: object = {}, password?: string) {
  const host = await db.createUser({ nickname: 'Värd' });
  const s = await db.rpc<Snap>(host, 'create_room', {
    settings,
    ...(password ? { password } : {}),
  });
  return { host, roomId: s.room.id, code: s.room.code };
}

const join = (uid: string, code: string, password?: string) =>
  db.rpc<Snap>(uid, 'join_room', { code, ...(password !== undefined ? { password } : {}) });
const joinError = (uid: string, code: string, password?: string) =>
  db.rpcError(uid, 'join_room', { code, ...(password !== undefined ? { password } : {}) });

describe('join_room', () => {
  it('joins by code case-insensitively and broadcasts player_joined with stateVersion + 1', async () => {
    const { host, roomId, code } = await newRoom();
    const guest = await db.createUser({ nickname: 'Gäst', avatar: 'av05' });
    await db.clearBroadcasts();
    const s = await join(guest, ` ${code.toLowerCase()} `);
    expect(s.room.id).toBe(roomId);
    expect(s.room.stateVersion).toBe(2);
    expect(s.me).toMatchObject({ userId: guest, isHost: false });
    expect(s.players.map((p) => p.userId)).toEqual([host, guest]);
    const msgs = await db.broadcasts(`room:${roomId}`);
    expect(msgs.map((m) => m.payload)).toEqual([
      {
        type: 'player_joined',
        roomId,
        stateVersion: 2,
        payload: expect.objectContaining({
          userId: guest,
          nickname: 'Gäst',
          avatar: 'av05',
          isHost: false,
        }),
      },
    ]);
  });

  it('unknown code → room_not_found; a closed room → room_closed', async () => {
    const uid = await db.createUser();
    expect((await joinError(uid, 'ZZZZZZ')).code).toBe('room_not_found');
    const { roomId, code } = await newRoom();
    await db.sql(`update rooms set state = 'CLOSED' where id = $1`, [roomId]);
    expect((await joinError(uid, code)).code).toBe('room_closed');
  });

  it('password: missing → password_required, wrong → wrong_password, right → joined', async () => {
    const { code } = await newRoom({}, 'hemlig');
    const uid = await db.createUser();
    expect(await joinError(uid, code)).toEqual({
      code: 'password_required',
      detail: undefined,
      sqlState: 'P0001',
    });
    expect(await joinError(uid, code, 'fel')).toEqual({
      code: 'wrong_password',
      detail: undefined,
      sqlState: 'P0001',
    });
    expect((await join(uid, code, 'hemlig')).players).toHaveLength(2);
  });

  it('5 wrong passwords in 10 min → rate_limited (even with the right one), per room', async () => {
    const { code } = await newRoom({}, 'hemlig');
    const other = await newRoom({}, 'annan');
    const uid = await db.createUser();
    db.clock.set('2026-12-02T10:00:00Z');
    for (let i = 0; i < 5; i++)
      expect((await joinError(uid, code, `fel${i}`)).code).toBe('wrong_password');
    expect((await joinError(uid, code, 'hemlig')).code).toBe('rate_limited');
    // Another room is unaffected.
    expect((await join(uid, other.code, 'annan')).players).toHaveLength(2);
    db.clock.advance(601);
    expect((await join(uid, code, 'hemlig')).players).toHaveLength(2);
    db.clock.reset();
  });

  it('a full room → room_full with maxPlayers for the gentle Pro note', async () => {
    const { code } = await newRoom({ maxPlayers: 2 });
    await join(await db.createUser(), code);
    expect(await joinError(await db.createUser(), code)).toEqual({
      code: 'room_full',
      detail: '{"maxPlayers": 2}',
      sqlState: 'P0001',
    });
  });

  it('free players can fill a Pro host 50-player room beyond 10', async () => {
    const host = await db.createUser();
    await db.grant(host);
    const s = await db.rpc<Snap>(host, 'create_room', { settings: { maxPlayers: 50 } });
    let last: Snap | undefined;
    for (let i = 0; i < 11; i++) last = await join(await db.createUser(), s.room.code);
    expect(last?.players).toHaveLength(12);
  });

  it('duplicate nicknames get "#2", "#3" (case-insensitive)', async () => {
    const { code } = await newRoom();
    const names: string[] = [];
    for (const nick of ['Kim', 'kim', 'Kim']) {
      const s = await join(await db.createUser({ nickname: nick }), code);
      names.push(s.players.at(-1)?.nickname as string);
    }
    expect(names).toEqual(['Kim', 'kim#2', 'Kim#3']);
  });

  it('a 16-emoji nickname with its "#2" suffix fits the protocol (BJ-387)', async () => {
    const { code } = await newRoom();
    const emoji = '😀'.repeat(16);
    await join(await db.createUser({ nickname: emoji }), code);
    const s = await join(await db.createUser({ nickname: emoji }), code);
    expect(s.players.at(-1)?.nickname).toBe(`${emoji}#2`);
    await expect(
      db.sql(`update room_players set nickname = repeat('x', 21) where nickname = $1`, [
        `${emoji}#2`,
      ]),
    ).rejects.toThrow(/room_players_nickname_length/u);
  });

  it('kicked with a ban → kicked until it expires', async () => {
    const { roomId, code } = await newRoom();
    const uid = await db.createUser();
    await join(uid, code);
    db.clock.set('2026-12-02T10:00:00Z');
    await db.sql(
      `update room_players set left_at = now(), left_reason = 'kicked',
              kicked_until = '2026-12-02T10:10:00Z' where room_id = $1 and user_id = $2`,
      [roomId, uid],
    );
    expect(await joinError(uid, code)).toEqual({
      code: 'kicked',
      detail: '{"until": "2026-12-02T10:10:00.000Z"}',
      sqlState: 'P0001',
    });
    db.clock.advance(601);
    expect((await join(uid, code)).players).toHaveLength(2);
    db.clock.reset();
  });

  it('a banned user → banned', async () => {
    const { code } = await newRoom();
    const uid = await db.createUser();
    await db.sql(`update profiles set banned_until = now() + interval '1 day' where id = $1`, [
      uid,
    ]);
    expect((await joinError(uid, code)).code).toBe('banned');
  });

  it('blocked by the host → blocked; a mute does not stop joining', async () => {
    const { host, code } = await newRoom();
    const blocked = await db.createUser();
    const muted = await db.createUser();
    await db.sql(
      `insert into blocks (user_id, blocked_user_id, kind) values ($1, $2, 'block'), ($1, $3, 'mute')`,
      [host, blocked, muted],
    );
    expect((await joinError(blocked, code)).code).toBe('blocked');
    expect((await join(muted, code)).players).toHaveLength(2);
  });

  it('a present member rejoining keeps the seat; no broadcast, no version bump', async () => {
    const { roomId, code } = await newRoom();
    const uid = await db.createUser();
    await join(uid, code);
    await db.sql(
      `update room_players set score_total = 35, last_seen_at = now() - interval '4 minutes'
                   where user_id = $1`,
      [uid],
    );
    await db.clearBroadcasts();
    const s = await join(uid, code);
    expect(s.room.stateVersion).toBe(2);
    expect(s.players.find((p) => p.userId === uid)?.scoreTotal).toBe(35);
    expect(await db.broadcasts(`room:${roomId}`)).toEqual([]);
    const [row] = await db.sql<{ fresh: boolean }>(
      `select last_seen_at > now() - interval '1 minute' as fresh from room_players where user_id = $1`,
      [uid],
    );
    expect(row?.fresh).toBe(true);
  });

  it('a player who left keeps their score when they come back', async () => {
    const { roomId, code } = await newRoom();
    const uid = await db.createUser();
    await join(uid, code);
    await db.sql(
      `update room_players set score_total = 20, left_at = now(), left_reason = 'left' where user_id = $1`,
      [uid],
    );
    const s = await join(uid, code);
    expect(s.players.find((p) => p.userId === uid)?.scoreTotal).toBe(20);
    const [row] = await db.sql(
      `select left_at, left_reason from room_players where room_id = $1 and user_id = $2`,
      [roomId, uid],
    );
    expect(row).toEqual({ left_at: null, left_reason: null });
  });

  it('joining a running game seats the player as waiting (late join)', async () => {
    const { roomId, code } = await newRoom();
    await db.sql(`update rooms set state = 'ANSWERING' where id = $1`, [roomId]);
    const uid = await db.createUser();
    await join(uid, code);
    expect(await db.sql('select waiting from room_players where user_id = $1', [uid])).toEqual([
      { waiting: true },
    ]);
  });

  it('30 join attempts per hour, failed ones included (OQ-10)', async () => {
    const uid = await db.createUser();
    db.clock.set('2026-12-02T12:00:00Z');
    for (let i = 0; i < 30; i++)
      expect((await joinError(uid, 'ZZZZZZ')).code).toBe('room_not_found');
    expect((await joinError(uid, 'ZZZZZZ')).code).toBe('rate_limited');
    db.clock.advance(3601);
    expect((await joinError(uid, 'ZZZZZZ')).code).toBe('room_not_found');
    db.clock.reset();
  });

  it('strict payload → invalid_payload', async () => {
    const uid = await db.createUser();
    for (const p of [
      {},
      { code: 123456 },
      { code: 'ABCDEF', password: 1 },
      { code: 'ABCDEF', x: 1 },
    ]) {
      expect((await db.rpcError(uid, 'join_room', p)).code).toBe('invalid_payload');
    }
  });
});
