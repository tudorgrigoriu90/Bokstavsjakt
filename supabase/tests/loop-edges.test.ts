import { randomUUID } from 'node:crypto';
import { openTestDb } from './helpers/testdb';
import type { TestDb } from './helpers/testdb';

// BJ-400 · low-severity game-loop corrections, one test per item.

let db: TestDb;
beforeAll(async () => {
  db = await openTestDb();
});
afterAll(async () => {
  await db.close();
});
afterEach(() => db.clock.reset());

interface Snap {
  room: { id: string; code: string; state: string; stateVersion: number };
  round: { id: string; reviewCategoryIndex: number | null } | null;
}

const T0 = Date.parse('2026-12-04T18:00:00Z');
const at = (s: number) => db.clock.set(new Date(T0 + s * 1000));
const iso = (s: number) => new Date(T0 + s * 1000).toISOString();

async function tick(t: number, uid: string, roomId: string, p: object = {}) {
  at(t);
  await db.sql('update room_players set last_seen_at = $2 where room_id = $1', [roomId, iso(t)]);
  return db.rpc<Snap>(uid, 'advance_room', { roomId, ...p });
}

/** A room of 3 players in VALIDATING (category 0), every player answered "Bil" (letter B). */
async function validating() {
  at(0);
  const host = await db.createUser();
  const s = await db.rpc<Snap>(host, 'create_room', { settings: {} });
  const roomId = s.room.id;
  const players = [host];
  for (let i = 0; i < 2; i++) {
    const g = await db.createUser();
    await db.rpc(g, 'join_room', { code: s.room.code });
    players.push(g);
  }
  await db.rpc(host, 'start_game', { roomId });
  await db.sql('update rounds set letter = $2 where room_id = $1', [roomId, 'B']);
  await tick(3, host, roomId);
  const [round] = await db.sql<{ id: string }>('select id from rounds where room_id = $1', [
    roomId,
  ]);
  const roundId = (round as { id: string }).id;
  for (const uid of players) {
    at(10);
    await db.rpc(uid, 'submit_answers', {
      roomId,
      roundId,
      answers: Array(8).fill('Bil'),
      idempotencyKey: randomUUID(),
    });
  }
  await tick(93, host, roomId);
  const v = await tick(96, host, roomId);
  expect(v.room.state).toBe('VALIDATING');
  return { players: players as [string, string, string], roomId, roundId };
}

const reviewIndex = async (roomId: string) =>
  (
    await db.sql<{ i: number }>(
      'select review_category_index as i from rounds where room_id = $1',
      [roomId],
    )
  )[0]?.i;

describe('BJ-400 · game-loop edges', () => {
  it('a player leaving while the others are done advances the review', async () => {
    const { players, roomId, roundId } = await validating();
    const [p0, p1, p2] = players;
    at(100);
    for (const uid of [p0, p1]) {
      await db.rpc(uid, 'submit_reviews', {
        roomId,
        roundId,
        categoryIndex: 0,
        reportedUserIds: [],
      });
    }
    expect(await reviewIndex(roomId)).toBe(0);
    await db.rpc(p2, 'leave_room', { roomId });
    expect(await reviewIndex(roomId)).toBe(1);
  });

  it('a kicked player counts the same way', async () => {
    const { players, roomId, roundId } = await validating();
    const [p0, p1, p2] = players;
    at(100);
    await db.rpc(p0, 'submit_reviews', { roomId, roundId, categoryIndex: 0, reportedUserIds: [] });
    await db.rpc(p2, 'submit_reviews', { roomId, roundId, categoryIndex: 0, reportedUserIds: [] });
    expect(await reviewIndex(roomId)).toBe(0);
    await db.rpc(p0, 'kick_player', { roomId, userId: p1, ban: false });
    expect(await reviewIndex(roomId)).toBe(1);
  });

  it('only a host request with expectedVersion skips ahead as host', async () => {
    const { players, roomId } = await validating();
    const [host] = players;
    const before = await reviewIndex(roomId);
    // Review deadline 20 s from t = 96: not due at t = 100, nobody is done.
    await db.sql('update rounds set review_deadline_at = null where room_id = $1', [roomId]);
    await db.sql('update rooms set deadline_at = null where id = $1', [roomId]);
    const plain = await tick(100, host, roomId);
    expect(await reviewIndex(roomId)).toBe(before);
    await tick(100, host, roomId, { expectedVersion: plain.room.stateVersion });
    expect(await reviewIndex(roomId)).toBe((before ?? 0) + 1);
  });

  it('the COLLECTING guard reads the stored grace', async () => {
    at(0);
    const host = await db.createUser();
    const s = await db.rpc<Snap>(host, 'create_room', { settings: {} });
    const g = await db.createUser();
    await db.rpc(g, 'join_room', { code: s.room.code });
    await db.rpc(host, 'start_game', { roomId: s.room.id });
    await tick(3, host, s.room.id);
    await tick(93, host, s.room.id);
    expect((await tick(93, host, s.room.id)).room.state).toBe('COLLECTING');
    // A longer grace stored on the round (e.g. from config at STOPP time) is honoured.
    await db.sql('update rounds set grace_until = $2 where room_id = $1', [s.room.id, iso(100)]);
    const [ctx] = await db.sql<{ g: string }>(
      `select bj.room_ctx(r, false) ->> 'graceUntil' as g from rooms r where id = $1`,
      [s.room.id],
    );
    expect(Date.parse(ctx?.g ?? '')).toBe(T0 + 100_000);
    expect((await tick(97, host, s.room.id)).room.state).toBe('COLLECTING');
    expect((await tick(100, host, s.room.id)).room.state).toBe('VALIDATING');
  });

  it('a restarted letter pool never repeats the last letter', async () => {
    for (let i = 0; i < 20; i++) {
      const [r] = await db.sql<{ d: { letter: string; used: string[] } }>(
        `select bj.draw_letter(array['A','B','C'], array['A','C','B']) as d`,
      );
      expect(r?.d.letter).not.toBe('B');
      expect(r?.d.used).toEqual([r?.d.letter]);
    }
    const [one] = await db.sql<{ d: { letter: string } }>(
      `select bj.draw_letter(array['A'], array['A']) as d`,
    );
    expect(one?.d.letter).toBe('A');
  });

  it('room passwords are hashed with bcrypt cost 10', async () => {
    const host = await db.createUser();
    const s = await db.rpc<Snap>(host, 'create_room', { settings: {}, password: 'hemlig' });
    const [r] = await db.sql<{ h: string }>('select password_hash as h from rooms where id = $1', [
      s.room.id,
    ]);
    expect(r?.h).toMatch(/^\$2[abxy]\$10\$/);
  });

  it('wrong passwords from many players lock the room for everyone', async () => {
    await db.sql(
      `update app_config set value = value || '{"roomPasswordFailures": 3}' where key = 'limits'`,
    );
    try {
      const host = await db.createUser();
      const s = await db.rpc<Snap>(host, 'create_room', { settings: {}, password: 'hemlig' });
      at(0);
      for (let i = 0; i < 3; i++) {
        const uid = await db.createUser();
        expect(
          (await db.rpcError(uid, 'join_room', { code: s.room.code, password: 'fel' })).code,
        ).toBe('wrong_password');
      }
      const late = await db.createUser();
      expect(
        (await db.rpcError(late, 'join_room', { code: s.room.code, password: 'hemlig' })).code,
      ).toBe('rate_limited');
      at(601);
      await db.rpc(late, 'join_room', { code: s.room.code, password: 'hemlig' });
    } finally {
      await db.sql(
        `update app_config set value = value || '{"roomPasswordFailures": 30}' where key = 'limits'`,
      );
    }
  });

  it('limits.roomPasswordFailures is 30', async () => {
    const [row] = await db.sql<{ v: number }>(
      `select (value ->> 'roomPasswordFailures')::int as v from app_config where key = 'limits'`,
    );
    expect(row?.v).toBe(30);
  });

  it('an entitlement for an auth user without a profile creates the profile', async () => {
    const uid = randomUUID();
    await db.sql('insert into auth.users (id) values ($1)', [uid]);
    const r = await db.sql(`select bj.set_entitlement($1, 'pro', true, null, now()) as r`, [uid]);
    expect(r).toEqual([{ r: 'applied' }]);
    expect(await db.sql('select id from profiles where id = $1', [uid])).toHaveLength(1);
  });

  it('the daily challenge accepts yesterday for 60 s after midnight', async () => {
    db.clock.set('2026-11-04T23:00:30Z'); // 00:00:30 on 5 Nov in Stockholm
    const [ok] = await db.sql<{ d: boolean }>(
      `select bj.daily_date_open('2026-11-04'::date, 'sv') as d`,
    );
    expect(ok?.d).toBe(true);
    db.clock.set('2026-11-04T23:01:01Z');
    const [late] = await db.sql<{ d: boolean }>(
      `select bj.daily_date_open('2026-11-04'::date, 'sv') as d`,
    );
    expect(late?.d).toBe(false);
    const [today] = await db.sql<{ d: boolean }>(
      `select bj.daily_date_open('2026-11-05'::date, 'sv') as d`,
    );
    expect(today?.d).toBe(true);
  });

  it('bj.now() follows the lock time inside a transaction', async () => {
    const host = await db.createUser();
    const s = await db.rpc<Snap>(host, 'create_room', { settings: {} });
    const r = await db.admin(async (q) => {
      const [t0] = await q<{ t: Date }>('select bj.now() as t');
      await q('select pg_sleep(0.05)');
      await q('select bj.lock_room($1)', [s.room.id]);
      const [t1] = await q<{ t: Date }>('select bj.now() as t');
      const [l] = await q<{ l: string }>("select current_setting('bj.locked_at') as l");
      return { t0: t0?.t, t1: t1?.t, l: l?.l };
    });
    expect((r.t1 as Date).getTime()).toBeGreaterThan((r.t0 as Date).getTime() + 40);
    expect(Date.parse(r.l ?? '')).toBe((r.t1 as Date).getTime());
  });
});
