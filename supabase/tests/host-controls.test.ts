import { randomUUID } from 'node:crypto';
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
  room: {
    id: string;
    hostId: string;
    state: string;
    stateVersion: number;
    hasPassword: boolean;
    settings: { rounds: number; maxPlayers: number; categories: unknown[] };
  };
  players: { userId: string; isHost: boolean }[];
  me: { isHost: boolean };
}

/** A lobby with a host and `n` guests. */
async function lobby(n = 2) {
  const host = await db.createUser({ nickname: 'Värd' });
  const s = await db.rpc<Snap>(host, 'create_room', { settings: {} });
  const code = (
    await db.sql<{ code: string }>('select code from rooms where id = $1', [s.room.id])
  )[0]?.code as string;
  const guests: string[] = [];
  for (let i = 0; i < n; i++) {
    const g = await db.createUser();
    await db.rpc(g, 'join_room', { code });
    guests.push(g);
  }
  return { host, guests, roomId: s.room.id, code };
}

const version = async (roomId: string) =>
  (await db.sql<{ v: number }>('select state_version as v from rooms where id = $1', [roomId]))[0]
    ?.v;

describe('update_room_settings', () => {
  it('the host changes settings in the lobby: merged, validated, one state_changed', async () => {
    const { host, roomId } = await lobby();
    const before = await version(roomId);
    await db.clearBroadcasts();
    const s = await db.rpc<Snap>(host, 'update_room_settings', {
      roomId,
      settings: { rounds: 3 },
      password: 'hemlig',
    });
    expect(s.room.settings.rounds).toBe(3);
    expect(s.room.settings.categories).toHaveLength(8);
    expect(s.room.hasPassword).toBe(true);
    expect(s.room.stateVersion).toBe((before as number) + 1);
    const msgs = await db.broadcasts(`room:${roomId}`);
    expect(msgs.map((m) => [m.event, m.payload.stateVersion])).toEqual([
      ['state_changed', s.room.stateVersion],
    ]);
    // Absent password keeps it, null removes it.
    expect(
      (await db.rpc<Snap>(host, 'update_room_settings', { roomId, settings: {} })).room.hasPassword,
    ).toBe(true);
    expect(
      (await db.rpc<Snap>(host, 'update_room_settings', { roomId, settings: {}, password: null }))
        .room.hasPassword,
    ).toBe(false);
  });

  it('same validation as create_room', async () => {
    const { host, roomId } = await lobby(0);
    const err = (settings: unknown, extra: object = {}) =>
      db.rpcError(host, 'update_room_settings', { roomId, settings, ...extra });
    expect((await err({ rounds: 0 })).code).toBe('invalid_settings');
    expect((await err({ maxPlayers: 20 })).code).toBe('pro_required');
    expect((await err([])).code).toBe('invalid_settings');
    expect((await err({}, { password: 'abc' })).code).toBe('invalid_settings');
    const custom = (name: string) => ({ id: null, name, custom: true, dict: null });
    expect(
      (await err({ categories: [custom('Aa'), custom('Bb'), custom('Cc'), custom('Dd')] })).code,
    ).toBe('custom_category_limit');
  });

  it('BJ-467: a free room opened under the old limit (10) keeps it; raising it needs Pro', async () => {
    const { host, roomId } = await lobby(0);
    await db.sql(
      `update rooms set max_players = 10,
              settings = jsonb_set(settings, '{maxPlayers}', '10') where id = $1`,
      [roomId],
    );
    const s = await db.rpc<Snap>(host, 'update_room_settings', {
      roomId,
      settings: { maxPlayers: 10, rounds: 3 },
    });
    expect(s.room.settings.maxPlayers).toBe(10);
    expect(
      (await db.rpcError(host, 'update_room_settings', { roomId, settings: { maxPlayers: 11 } }))
        .code,
    ).toBe('pro_required');
  });

  it('maxPlayers cannot drop below the players present', async () => {
    const { host, roomId } = await lobby(2);
    expect(
      await db.rpcError(host, 'update_room_settings', { roomId, settings: { maxPlayers: 2 } }),
    ).toMatchObject({
      code: 'invalid_settings',
      detail: '{"field": "maxPlayers"}',
    });
    expect(
      (await db.rpc<Snap>(host, 'update_room_settings', { roomId, settings: { maxPlayers: 3 } }))
        .room.settings.maxPlayers,
    ).toBe(3);
  });

  it('not_host for guests, not_member for outsiders, wrong_state outside LOBBY', async () => {
    const { host, guests, roomId } = await lobby(1);
    expect(
      (await db.rpcError(guests[0] as string, 'update_room_settings', { roomId, settings: {} }))
        .code,
    ).toBe('not_host');
    expect(
      (await db.rpcError(await db.createUser(), 'update_room_settings', { roomId, settings: {} }))
        .code,
    ).toBe('not_member');
    await db.sql(`update rooms set state = 'ANSWERING' where id = $1`, [roomId]);
    expect((await db.rpcError(host, 'update_room_settings', { roomId, settings: {} })).code).toBe(
      'wrong_state',
    );
  });

  it('a stale expectedVersion returns the snapshot without changing anything', async () => {
    const { host, roomId } = await lobby(0);
    const v = (await version(roomId)) as number;
    await db.clearBroadcasts();
    const s = await db.rpc<Snap>(host, 'update_room_settings', {
      roomId,
      settings: { rounds: 9 },
      expectedVersion: v - 1,
    });
    expect(s.room).toMatchObject({ stateVersion: v, settings: { rounds: 5 } });
    expect(await db.broadcasts()).toEqual([]);
    const ok = await db.rpc<Snap>(host, 'update_room_settings', {
      roomId,
      settings: { rounds: 9 },
      expectedVersion: v,
    });
    expect(ok.room.settings.rounds).toBe(9);
  });

  it('strict payload', async () => {
    const { host, roomId } = await lobby(0);
    expect((await db.rpcError(host, 'update_room_settings', { roomId })).code).toBe(
      'invalid_payload',
    );
    expect(
      (await db.rpcError(host, 'update_room_settings', { roomId, settings: {}, x: 1 })).code,
    ).toBe('invalid_payload');
  });
});

describe('kick_player', () => {
  it('removes the player; ban = true blocks rejoining for 10 minutes', async () => {
    const { host, guests, roomId, code } = await lobby(2);
    const [a, b] = guests as [string, string];
    db.clock.set('2026-12-02T10:00:00Z');
    await db.clearBroadcasts();
    const s = await db.rpc<Snap>(host, 'kick_player', { roomId, userId: a, ban: true });
    expect(s.players.map((p) => p.userId)).not.toContain(a);
    const msgs = await db.broadcasts(`room:${roomId}`);
    expect(msgs.map((m) => [m.event, m.payload.stateVersion])).toEqual([
      ['state_changed', s.room.stateVersion],
      ['player_left', s.room.stateVersion],
    ]);
    expect(msgs[1]?.payload.payload).toEqual({ userId: a, reason: 'kicked' });
    expect((await db.rpcError(a, 'join_room', { code })).code).toBe('kicked');
    expect((await db.rpcError(a, 'get_room_snapshot', { roomId })).code).toBe('not_member');
    db.clock.advance(601);
    await db.rpc(a, 'join_room', { code });
    // Without a ban the player may come straight back.
    await db.rpc(host, 'kick_player', { roomId, userId: b, ban: false });
    await db.rpc(b, 'join_room', { code });
    db.clock.reset();
  });

  it('cannot_kick_self, not_host, not_member for a non-member target', async () => {
    const { host, guests, roomId } = await lobby(1);
    expect(
      (await db.rpcError(host, 'kick_player', { roomId, userId: host, ban: false })).code,
    ).toBe('cannot_kick_self');
    expect(
      (await db.rpcError(guests[0] as string, 'kick_player', { roomId, userId: host, ban: false }))
        .code,
    ).toBe('not_host');
    expect(
      (await db.rpcError(host, 'kick_player', { roomId, userId: randomUUID(), ban: false })).code,
    ).toBe('not_member');
    expect((await db.rpcError(host, 'kick_player', { roomId, userId: host })).code).toBe(
      'invalid_payload',
    );
    expect(
      (await db.rpcError(host, 'kick_player', { roomId, userId: host, ban: 'yes' })).code,
    ).toBe('invalid_payload');
  });

  it('a stale expectedVersion does not kick', async () => {
    const { host, guests, roomId } = await lobby(1);
    const s = await db.rpc<Snap>(host, 'kick_player', {
      roomId,
      userId: guests[0],
      ban: false,
      expectedVersion: 1,
    });
    expect(s.players).toHaveLength(2);
  });
});

describe('transfer_host', () => {
  it('moves the crown to a present member with one state_changed', async () => {
    const { host, guests, roomId } = await lobby(1);
    const g = guests[0] as string;
    await db.clearBroadcasts();
    const s = await db.rpc<Snap>(host, 'transfer_host', { roomId, userId: g });
    expect(s.room.hostId).toBe(g);
    expect(s.me.isHost).toBe(false);
    expect(s.players.find((p) => p.userId === g)?.isHost).toBe(true);
    expect((await db.broadcasts()).map((m) => m.event)).toEqual(['state_changed']);
    // The old host is now an ordinary player.
    expect((await db.rpcError(host, 'transfer_host', { roomId, userId: host })).code).toBe(
      'not_host',
    );
  });

  it('not_member target; transferring to yourself or a stale version changes nothing', async () => {
    const { host, guests, roomId } = await lobby(1);
    expect((await db.rpcError(host, 'transfer_host', { roomId, userId: randomUUID() })).code).toBe(
      'not_member',
    );
    const v = (await version(roomId)) as number;
    expect(
      (await db.rpc<Snap>(host, 'transfer_host', { roomId, userId: host })).room.stateVersion,
    ).toBe(v);
    expect(
      (
        await db.rpc<Snap>(host, 'transfer_host', {
          roomId,
          userId: guests[0],
          expectedVersion: v + 5,
        })
      ).room.hostId,
    ).toBe(host);
  });
});

describe('close_room', () => {
  it('the host closes a lobby: CLOSED with one state_changed; repeating is a no-op', async () => {
    const { host, roomId, code } = await lobby(1);
    await db.clearBroadcasts();
    expect(await db.rpc(host, 'close_room', { roomId })).toEqual({ ok: true });
    const msgs = await db.broadcasts(`room:${roomId}`);
    expect(msgs.map((m) => m.event)).toEqual(['state_changed']);
    expect(msgs[0]?.payload.payload).toMatchObject({ room: { state: 'CLOSED' } });
    expect(await db.rpc(host, 'close_room', { roomId })).toEqual({ ok: true });
    expect(await db.broadcasts(`room:${roomId}`)).toHaveLength(1);
    expect((await db.rpcError(await db.createUser(), 'join_room', { code })).code).toBe(
      'room_closed',
    );
  });

  it('closes from GAME_OVER; mid-game → wrong_state; guests → not_host', async () => {
    const { host, guests, roomId } = await lobby(1);
    expect((await db.rpcError(guests[0] as string, 'close_room', { roomId })).code).toBe(
      'not_host',
    );
    await db.sql(`update rooms set state = 'VALIDATING' where id = $1`, [roomId]);
    expect((await db.rpcError(host, 'close_room', { roomId })).code).toBe('wrong_state');
    await db.sql(`update rooms set state = 'GAME_OVER' where id = $1`, [roomId]);
    expect(await db.rpc(host, 'close_room', { roomId })).toEqual({ ok: true });
  });
});
