import { Client } from 'pg';
import { pgConfig } from './helpers/config';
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
// Each test sweeps only its own room: rooms left over from earlier tests are closed first.
beforeEach(async () => {
  await db.sql(`update rooms set state = 'CLOSED', closed_at = now() where state <> 'CLOSED'`);
});

interface Snap {
  room: { id: string; state: string; stateVersion: number; hostId: string };
}

const T0 = Date.parse('2026-12-05T21:00:00Z');
const at = (s: number) => db.clock.set(new Date(T0 + s * 1000));
const iso = (s: number) => new Date(T0 + s * 1000).toISOString();

async function lobby(n = 3, settings: object = {}) {
  at(0);
  const host = await db.createUser();
  const s = await db.rpc<Snap>(host, 'create_room', { settings });
  const roomId = s.room.id;
  const [{ code }] = (await db.sql<{ code: string }>('select code from rooms where id = $1', [
    roomId,
  ])) as [{ code: string }];
  const guests: string[] = [];
  for (let i = 1; i < n; i++) {
    const g = await db.createUser();
    await db.rpc(g, 'join_room', { code });
    guests.push(g);
  }
  return { host, guests, roomId };
}

/** Runs the cron command at time t (optionally keeping every player's heartbeat fresh first). */
async function sweep(t: number, fresh?: string) {
  at(t);
  if (fresh) {
    await db.sql(
      'update room_players set last_seen_at = $2 where room_id = $1 and left_at is null',
      [fresh, iso(t)],
    );
  }
  const [r] = await db.sql<{ n: number }>('select bj.sweep_rooms() as n');
  return (r as { n: number }).n;
}

const room = async (roomId: string) =>
  (
    await db.sql<{ state: string; state_version: number; host_id: string }>(
      'select state, state_version, host_id from rooms where id = $1',
      [roomId],
    )
  )[0];

describe('bj.sweep_rooms (pg_cron every minute)', () => {
  it('is scheduled every minute', async () => {
    expect(
      await db.sql(`select schedule, command from cron.job where jobname = 'bj-sweep-rooms'`),
    ).toEqual([{ schedule: '* * * * *', command: 'call bj.sweep_rooms_job()' }]);
  });

  it('advances rooms past their deadline although no client calls; idempotent', async () => {
    const { host, roomId } = await lobby(3, { timePreset: 'snabb' });
    await db.rpc(host, 'start_game', { roomId });
    expect(await sweep(2, roomId)).toBe(0);
    expect((await room(roomId))?.state).toBe('LETTER_REVEAL');
    expect(await sweep(10, roomId)).toBe(1);
    expect((await room(roomId))?.state).toBe('ANSWERING');
    // Answering deadline 10 + 60 s.
    expect(await sweep(69, roomId)).toBe(0);
    await db.clearBroadcasts();
    expect(await sweep(70, roomId)).toBe(1);
    const after = await room(roomId);
    expect(after?.state).toBe('COLLECTING');
    expect(await sweep(70, roomId)).toBe(0);
    expect(await room(roomId)).toEqual(after);
    expect((await db.broadcasts(`room:${roomId}`)).map((m) => m.event)).toEqual([
      'state_changed',
      'stop_pressed',
    ]);
  });

  it('closes a LOBBY idle for 30 minutes, not earlier', async () => {
    const { roomId } = await lobby();
    expect(await sweep(1799, roomId)).toBe(0);
    expect((await room(roomId))?.state).toBe('LOBBY');
    expect(await sweep(1800, roomId)).toBe(1);
    expect((await room(roomId))?.state).toBe('CLOSED');
    // Closed rooms are left alone.
    expect(await sweep(4000, roomId)).toBe(0);
  });

  it('closes a GAME_OVER room idle for 30 minutes', async () => {
    const { roomId } = await lobby();
    await db.sql(
      "update rooms set state = 'GAME_OVER', deadline_at = null, last_activity_at = $2 where id = $1",
      [roomId, iso(100)],
    );
    expect(await sweep(1899, roomId)).toBe(0);
    expect(await sweep(1900, roomId)).toBe(1);
    expect((await room(roomId))?.state).toBe('CLOSED');
  });

  it('closes an empty lobby', async () => {
    const { roomId } = await lobby();
    await db.sql('update room_players set left_at = $2, left_reason = $3 where room_id = $1', [
      roomId,
      iso(5),
      'left',
    ]);
    expect(await sweep(60)).toBe(1);
    expect((await room(roomId))?.state).toBe('CLOSED');
  });

  it('applies presence: host migration after 90 s (BJ-372), timeouts after 5 min, then closes', async () => {
    const { host, guests, roomId } = await lobby();
    at(91);
    await db.sql('update room_players set last_seen_at = $3 where room_id = $1 and user_id <> $2', [
      roomId,
      host,
      iso(91),
    ]);
    expect(await sweep(91)).toBe(1);
    expect(guests).toContain((await room(roomId))?.host_id);
    // Nobody heard from for 5 minutes: everyone times out and the room closes.
    expect(await sweep(400)).toBe(1);
    expect((await room(roomId))?.state).toBe('CLOSED');
    expect(
      await db.sql<{ n: number }>(
        `select count(*)::int as n from room_players where room_id = $1 and left_reason = 'timeout'`,
        [roomId],
      ),
    ).toEqual([{ n: 3 }]);
  });
});

describe('bj.sweep_rooms_job: one transaction per room (BJ-409)', () => {
  it('is a procedure, and it is what pg_cron calls', async () => {
    expect(
      await db.sql(`select prokind from pg_proc where oid = 'bj.sweep_rooms_job'::regproc`),
    ).toEqual([{ prokind: 'p' }]);
  });

  it('skips a room another connection holds, commits the others, catches up next minute', async () => {
    const a = await lobby(2);
    const b = await lobby(2);
    at(0);
    await db.rpc(a.host, 'start_game', { roomId: a.roomId });
    await db.rpc(b.host, 'start_game', { roomId: b.roomId });

    const holder = new Client(pgConfig(db.name));
    const sweeper = new Client(pgConfig(db.name));
    await holder.connect();
    await sweeper.connect();
    try {
      // A player's RPC is in the middle of room A.
      await holder.query('begin');
      await holder.query('select 1 from rooms where id = $1 for update', [a.roomId]);
      await sweeper.query(`set statement_timeout = '10s'`);
      await sweeper.query(`select set_config('bj.test_now', $1, false)`, [iso(4)]);

      // Does not wait for room A; room B's transition is committed and visible to others.
      await sweeper.query('call bj.sweep_rooms_job()');
      expect((await room(b.roomId))?.state).toBe('ANSWERING');
      expect((await room(a.roomId))?.state).toBe('LETTER_REVEAL');

      await holder.query('rollback');
      await sweeper.query('call bj.sweep_rooms_job()');
      expect((await room(a.roomId))?.state).toBe('ANSWERING');
    } finally {
      await holder.end();
      await sweeper.end();
    }
  });
});
