import { randomUUID } from 'node:crypto';
import { failure } from './helpers/errors';
import { openTestDb } from './helpers/testdb';
import type { TestDb } from './helpers/testdb';

let db: TestDb;

beforeAll(async () => {
  db = await openTestDb();
  const rows = await db.sql<{ dict: string }>(
    `select dict from (select distinct dict from category_library
      where lang = 'sv' and dict is not null and pack_id is null and season_id is null) x
      order by dict collate "C" limit 8`,
  );
  for (const { dict } of rows) {
    await db.sql(
      `insert into dictionary_entries (lang, dict, normalized)
       values ('sv', $1, 'bxa'), ('sv', $1, 'bxb'), ('sv', $1, 'bxc')`,
      [dict],
    );
  }
});
afterAll(async () => {
  await db.close();
});
afterEach(() => {
  db.clock.reset();
});

interface Row {
  rank: number;
  userId: string;
  nickname: string;
  avatar: string;
  points: number;
}
interface Board {
  top: Row[];
  me: Row | null;
  friends: Row[];
  final: boolean;
}

async function play(uid: string, answers: string[]) {
  const { date } = await db.rpc<{ date: string }>(uid, 'get_daily', { start: true });
  await db.rpc(uid, 'submit_daily', { date, answers, idempotencyKey: randomUUID() });
  return date;
}
/** The board of a finished day (BJ-405: nothing is shown before the day is final). */
async function board(uid: string, date: string) {
  await db.sql(`select bj.finalize_daily($1::date, 'sv')`, [date]);
  return db.rpc<Board>(uid, 'get_daily_leaderboard', { date });
}
/** The opt-in setting, through update_profile like the app (BJ-349); null removes the key. */
const optIn = (uid: string, on: boolean | null = true) =>
  db.rpc(uid, 'update_profile', { settings: { friendsLeaderboard: on } });

async function shareRoom(host: string, ...guests: string[]) {
  const s = await db.rpc<{ room: { code: string } }>(host, 'create_room', { settings: {} });
  for (const g of guests) await db.rpc(g, 'join_room', { code: s.room.code });
}

describe('get_daily_leaderboard: top and own rank (BJ-214)', () => {
  it('ranks by points with shared ranks for ties; rows carry nickname and avatar only', async () => {
    db.clock.set('2026-11-20T12:00:00Z');
    const a = await db.createUser({ nickname: 'Alva', avatar: 'av03' });
    const b = await db.createUser({ nickname: 'Bo' });
    const c = await db.createUser({ nickname: 'Cia' });
    const outsider = await db.createUser();
    // 3 players: 'bxa' once (33 % → 4 points each), totals a 8, b 4, c 4.
    const date = await play(a, ['bxa', 'bxb']);
    db.clock.advance(1);
    await play(b, ['bxc']);
    db.clock.advance(1);
    await play(c, ['bxc', 'zzz']);
    const r = await board(outsider, date);
    expect(r.top).toEqual([
      { rank: 1, userId: a, nickname: 'Alva', avatar: 'av03', points: 8 },
      { rank: 2, userId: b, nickname: 'Bo', avatar: 'av01', points: 4 },
      { rank: 2, userId: c, nickname: 'Cia', avatar: 'av01', points: 4 },
    ]);
    expect(r.me).toBeNull();
    expect(r.friends).toEqual([]);
    expect((await board(c, date)).me).toEqual(r.top[2]);
  });

  it('returns at most 100 rows and my rank outside them', async () => {
    db.clock.set('2026-11-21T12:00:00Z');
    const players = await Promise.all(Array.from({ length: 101 }, () => db.createUser()));
    let date = '';
    for (const p of players) date = await play(p, ['bxa']);
    const me = await db.createUser();
    await play(me, ['']);
    const r = await board(me, date);
    expect(r.top).toHaveLength(100);
    expect(r.top.every((x) => x.rank === 1 && x.points === 4)).toBe(true);
    expect(r.me).toMatchObject({ userId: me, rank: 102, points: 0 });
  });

  it('uses the frozen results after the day ends; unknown dates are empty', async () => {
    db.clock.set('2026-11-22T12:00:00Z');
    const a = await db.createUser();
    const date = await play(a, ['bxa']);
    db.clock.set('2026-11-23T12:00:00Z');
    await db.sql('select bj.daily_job()');
    await db.sql(`update daily_stats set count = 1000 where date = $1`, [date]);
    expect((await board(a, date)).me).toMatchObject({ rank: 1, points: 4 });
    expect(await board(a, '2020-01-01')).toEqual({ top: [], me: null, friends: [], final: false });
  });

  it.each([
    [{ date: 'igår' }, { field: 'date' }],
    [{}, { missingKey: 'date' }],
    [{ date: '2026-11-20', all: true }, { unknownKey: 'all' }],
  ])('invalid %j → invalid_payload %j', async (p, detail) => {
    const uid = await db.createUser();
    expect(await failure(db, uid, 'get_daily_leaderboard', p)).toEqual({
      code: 'invalid_payload',
      detail,
    });
  });
});

describe('friends leaderboard (opt-in, OQ-27)', () => {
  it('friends are opted-in players I shared a room with in the last 30 days, plus me', async () => {
    db.clock.set('2026-11-24T10:00:00Z');
    const [a, b, c, d] = [
      await db.createUser(),
      await db.createUser(),
      await db.createUser(),
      await db.createUser(),
    ];
    await optIn(a);
    await optIn(b);
    await optIn(d);
    await shareRoom(a, b, c); // c has not opted in
    db.clock.set('2026-11-24T12:00:00Z');
    const date = await play(a, ['bxa']);
    await play(b, ['bxb']);
    await play(c, ['bxc']);
    await play(d, ['']); // opted in but never shared a room with a
    const ids = async (uid: string) => (await board(uid, date)).friends.map((f) => f.userId);
    expect(new Set(await ids(a))).toEqual(new Set([a, b]));
    expect(new Set(await ids(b))).toEqual(new Set([a, b]));
    expect(await ids(c)).toEqual([]); // not opted in: no friends list
    expect(await ids(d)).toEqual([d]);
    // Rows carry the global rank.
    expect((await board(a, date)).friends.find((f) => f.userId === b)?.rank).toBe(1);
  });

  it('only pairs recorded while both had opted in count; opting out deletes my pairs', async () => {
    db.clock.set('2026-11-25T10:00:00Z');
    const [a, b] = [await db.createUser(), await db.createUser()];
    await optIn(a);
    await shareRoom(a, b); // b not opted in yet → no pair
    await optIn(b);
    const pairs = () => db.sql('select 1 from co_players where user_id = any($1)', [[a, b]]);
    expect(await pairs()).toEqual([]);
    await shareRoom(b, a);
    expect(await pairs()).toHaveLength(2);
    await optIn(b, false);
    expect(await pairs()).toEqual([]);
  });

  it('pairs older than 30 days no longer count', async () => {
    db.clock.set('2026-10-01T10:00:00Z');
    const [a, b] = [await db.createUser(), await db.createUser()];
    await optIn(a);
    await optIn(b);
    await shareRoom(a, b);
    db.clock.set('2026-10-31T09:59:59Z');
    let date = await play(a, ['bxa']);
    await play(b, ['bxb']);
    expect((await board(a, date)).friends).toHaveLength(2);
    db.clock.set('2026-11-01T10:00:01Z');
    date = await play(a, ['bxa']);
    await play(b, ['bxb']);
    expect((await board(a, date)).friends.map((f) => f.userId)).toEqual([a]);
  });

  it('pairs are invisible to clients and deleted with the account', async () => {
    const [a, b] = [await db.createUser(), await db.createUser()];
    await optIn(a);
    await optIn(b);
    await shareRoom(a, b);
    await expect(db.asUser(a, (q) => q('select * from co_players'))).rejects.toThrow(
      /permission denied/,
    );
    await db.sql('delete from auth.users where id = $1', [b]);
    expect(await db.sql('select 1 from co_players where user_id = $1', [a])).toEqual([]);
  });
});
