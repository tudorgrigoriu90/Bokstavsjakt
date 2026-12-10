import { openTestDb } from './helpers/testdb';
import type { TestDb } from './helpers/testdb';

/**
 * BJ-382 (audit REV-5) · Snabbspel finds a room that will actually start: it skips rooms the
 * player left in the last 10 minutes and lobbies waiting more than 3 minutes, tries the next room
 * when it loses the last seat, and creating a room counts against the room-creation limit.
 */
let db: TestDb;
beforeAll(async () => {
  db = await openTestDb();
  await db.sql(
    `update app_config set value = jsonb_set(value, '{publicRooms}', 'true') where key = 'flags'`,
  );
});
afterAll(async () => {
  await db.close();
});
beforeEach(async () => {
  await db.sql(`update rooms set state = 'CLOSED', closed_at = now() where state <> 'CLOSED'`);
});
afterEach(() => db.clock.reset());

interface Snap {
  room: { id: string; code: string; hostId: string };
}
const adult = () => db.createUser({ ageConfirmed: true });
const quick = (uid: string) => db.rpc<Snap>(uid, 'quick_play', { lang: 'sv' });
const settings = async () =>
  (await db.sql<{ s: unknown }>(`select bj.default_settings('sv') as s`))[0]?.s;

describe('Snabbspel rules (BJ-382)', () => {
  it('skips a room I left in the last 10 minutes (AC1)', async () => {
    db.clock.set('2026-12-10T12:00:00Z');
    const host = await adult();
    const room = await quick(host);
    const me = await adult();
    expect((await quick(me)).room.id).toBe(room.room.id);
    await db.rpc(me, 'leave_room', { roomId: room.room.id });
    db.clock.set('2026-12-10T12:01:00Z');
    expect((await quick(me)).room.id).not.toBe(room.room.id);
  });

  it('a room I left more than 10 minutes ago can be offered again (AC1)', async () => {
    db.clock.set('2026-12-10T12:00:00Z');
    const host = await adult();
    const room = await quick(host);
    await db.sql(`update rooms set state = 'ANSWERING' where id = $1`, [room.room.id]);
    const me = await adult();
    await db.rpc(me, 'join_room', { code: room.room.code });
    await db.rpc(me, 'leave_room', { roomId: room.room.id });
    db.clock.set('2026-12-10T12:11:00Z');
    await db.sql('update room_players set last_seen_at = $2 where room_id = $1', [
      room.room.id,
      '2026-12-10T12:11:00Z',
    ]);
    expect((await quick(me)).room.id).toBe(room.room.id);
  });

  it('a lobby waiting more than 3 minutes is not offered; a game in progress is (AC2)', async () => {
    db.clock.set('2026-12-10T12:00:00Z');
    const host = await adult();
    const room = await quick(host);
    db.clock.set('2026-12-10T12:03:01Z');
    const me = await adult();
    const mine = await quick(me);
    expect(mine.room.id).not.toBe(room.room.id);
    expect(mine.room.hostId).toBe(me);
    await db.sql(`update rooms set state = 'ANSWERING' where id = $1`, [room.room.id]);
    const other = await adult();
    // The fullest room first: both have one player; the older one (in game) is offered.
    expect((await quick(other)).room.id).toBe(room.room.id);
  });

  it('losing the last seat tries the next room before creating one (AC3)', async () => {
    const hostA = await adult();
    const a = await quick(hostA);
    const guest = await adult();
    await quick(guest); // A now has 2 players, so it is offered first
    await db.sql(`update rooms set state = 'ANSWERING' where id = $1`, [a.room.id]);
    const hostB = await adult();
    const b = await db.rpc<Snap>(hostB, 'create_room', { settings: await settings() });
    await db.sql('update rooms set is_public = true where id = $1', [b.room.id]);
    // A is listed but its last seat is taken as we join (simulated with a trigger).
    await db.sql(`
      create or replace function public.bj382_full() returns trigger language plpgsql as $$
      begin
        if new.room_id = '${a.room.id}' then raise exception 'room_full' using errcode = 'P0001'; end if;
        return new;
      end $$`);
    await db.sql(
      `create trigger bj382_full before insert on public.room_players
         for each row execute function public.bj382_full()`,
    );
    try {
      const me = await adult();
      expect((await quick(me)).room.id).toBe(b.room.id);
    } finally {
      await db.sql('drop trigger bj382_full on public.room_players');
      await db.sql('drop function public.bj382_full()');
    }
  });

  it('creating a room counts against the room-creation limit (AC3)', async () => {
    await db.sql(
      `update app_config set value = jsonb_set(value, '{roomCreatePerHour}', '1') where key = 'limits'`,
    );
    try {
      const me = await adult();
      const first = await quick(me);
      await db.rpc(me, 'leave_room', { roomId: first.room.id });
      await db.sql(`update rooms set state = 'CLOSED' where id = $1`, [first.room.id]);
      expect((await db.rpcError(me, 'quick_play', { lang: 'sv' })).code).toBe('rate_limited');
      expect((await db.rpcError(me, 'create_room', { settings: await settings() })).code).toBe(
        'rate_limited',
      );
    } finally {
      await db.sql(
        `update app_config set value = jsonb_set(value, '{roomCreatePerHour}', '10') where key = 'limits'`,
      );
    }
  });
});
