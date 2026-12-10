import { randomUUID } from 'node:crypto';
import { failure } from './helpers/errors';
import { openTestDb } from './helpers/testdb';
import type { TestDb } from './helpers/testdb';

/**
 * BJ-342 · Daily-challenge leagues for Club members: a season is a calendar month in the game
 * country. Members are ranked by their daily points within their tier (Bronze → Diamond); when a
 * season ends the top fifth moves up and the bottom fifth (and everyone without points) moves down.
 */
let db: TestDb;
beforeAll(async () => {
  db = await openTestDb();
});
afterAll(async () => {
  await db.close();
});
afterEach(() => db.clock.reset());

interface Row {
  rank: number;
  userId: string;
  nickname: string;
  points: number;
}
interface League {
  season: string;
  endsAt: string;
  tier: string;
  table: Row[];
  me: Row;
  promote: number;
  relegate: number;
  last: { season: string; tier: string; outcome: string } | null;
}

const club = (uid: string, expiresAt = '2099-01-01T00:00:00Z') =>
  db.sql(
    `insert into public.entitlements (user_id, product_id, active, source, expires_at)
     values ($1, 'club', true, 'test', $2)
     on conflict (user_id, product_id) do update set active = true, expires_at = $2`,
    [uid, expiresAt],
  );
/** A finished daily challenge day with frozen scores (lang sv unless given). */
async function day(date: string, scores: [string, number][], lang = 'sv') {
  await db.sql(
    `insert into daily_challenges (lang, date, letter, categories, finalized_at)
     values ($1, $2, 'B', '[]', now()) on conflict do nothing`,
    [lang, date],
  );
  for (const [uid, score] of scores) {
    await db.sql(
      `insert into daily_answers (lang, date, user_id, answers, score, result, idempotency_key)
       values ($1, $2, $3, '[]', $4, '{}', $5)`,
      [lang, date, uid, score, randomUUID()],
    );
  }
}
const league = (uid: string, p: object = {}) => db.rpc<League>(uid, 'get_league', p);
const job = () => db.sql('select bj.league_job()');
const tier = async (uid: string, lang = 'sv') =>
  (
    await db.sql<{ tier: number }>(
      'select tier from league_members where user_id = $1 and lang = $2',
      [uid, lang],
    )
  )[0]?.tier;

describe('leagues (BJ-342)', () => {
  it('is for Club members only; free players keep the daily leaderboard (AC2)', async () => {
    const free = await db.createUser();
    expect((await failure(db, free, 'get_league', {})).code).toBe('club_required');
    await club(free, '2026-01-01T00:00:00Z'); // lapsed
    expect((await failure(db, free, 'get_league', {})).code).toBe('club_required');
  });

  it('a member starts in Bronze and is ranked by daily points this season', async () => {
    db.clock.set('2027-03-10T12:00:00Z');
    const [a, b, c] = await Promise.all([db.createUser(), db.createUser(), db.createUser()]);
    for (const u of [a, b, c]) await club(u);
    const free = await db.createUser();
    await day('2027-02-27', [[a, 90]]); // last season: does not count
    await day('2027-03-02', [
      [a, 10],
      [b, 30],
      [free, 99],
    ]);
    await day('2027-03-03', [
      [a, 15],
      [c, 5],
    ]);
    const r = await league(a);
    expect(r).toMatchObject({
      season: '2027-03',
      endsAt: '2027-03-31T22:00:00.000Z', // midnight 1 April in Stockholm (CEST)
      tier: 'bronze',
      promote: 1,
      relegate: 0,
      last: null,
    });
    expect(r.table.map((x) => [x.userId, x.rank, x.points])).toEqual([
      [b, 1, 30],
      [a, 2, 25],
      [c, 3, 5],
    ]);
    expect(r.me).toMatchObject({ userId: a, rank: 2, points: 25 });
    // Romania has its own league.
    expect((await league(a, { lang: 'ro' })).table.map((x) => x.userId)).toEqual([a]);
  });

  it('season end promotes the top fifth and relegates the bottom fifth and non-players (AC1)', async () => {
    db.clock.set('2027-04-15T12:00:00Z');
    const users = await Promise.all(Array.from({ length: 10 }, () => db.createUser()));
    for (const u of users) await club(u);
    // Everyone in Silver (tier 2) for April.
    await db.sql(
      `insert into league_members (user_id, lang, tier) select unnest($1::uuid[]), 'sv', 2`,
      [users],
    );
    await day(
      '2027-04-10',
      users.slice(0, 9).map((u, i) => [u, 100 - i * 10] as [string, number]),
    );
    // users[9] did not play.
    db.clock.set('2027-04-30T22:30:00Z'); // 00:30 on 1 May in Stockholm
    await job();
    await job(); // idempotent
    expect(await Promise.all(users.map((u) => tier(u)))).toEqual([3, 3, 2, 2, 2, 2, 2, 2, 1, 1]);
    const first = await league(users[0] as string);
    expect(first).toMatchObject({
      season: '2027-05',
      tier: 'gold',
      last: { season: '2027-04', tier: 'silver', outcome: 'promoted' },
    });
    expect(first.table.map((x) => x.points)).toEqual([0, 0]); // ranks reset
    expect((await league(users[9] as string)).last).toMatchObject({ outcome: 'relegated' });
    expect((await league(users[4] as string)).last).toMatchObject({ outcome: 'stayed' });
  });

  it('Bronze never goes lower, Diamond never higher; lapsed members stay frozen', async () => {
    db.clock.set('2027-06-15T12:00:00Z');
    const [d1, d2, b1, lapsed] = await Promise.all(
      Array.from({ length: 4 }, () => db.createUser()),
    );
    for (const u of [d1, d2, b1]) await club(u as string);
    await club(lapsed as string, '2027-06-20T00:00:00Z');
    await db.sql(
      `insert into league_members (user_id, lang, tier) values
         ($1, 'sv', 5), ($2, 'sv', 5), ($3, 'sv', 1), ($4, 'sv', 3)`,
      [d1, d2, b1, lapsed],
    );
    await day('2027-06-10', [
      [d1 as string, 50],
      [d2 as string, 40],
    ]);
    db.clock.set('2027-06-30T23:00:00Z');
    await job();
    expect([await tier(d1 as string), await tier(d2 as string)]).toEqual([5, 5]);
    expect(await tier(b1 as string)).toBe(1);
    expect(await tier(lapsed as string)).toBe(3);
  });

  it('playing the daily challenge enrols a member; the table hides lapsed members', async () => {
    db.clock.set('2027-08-05T12:00:00Z');
    const [m, gone] = await Promise.all([db.createUser(), db.createUser()]);
    await club(m);
    await club(gone, '2027-08-04T00:00:00Z');
    await day('2027-08-02', [
      [m, 20],
      [gone, 40],
    ]);
    expect(await tier(m)).toBe(1);
    const ids = (await league(m)).table.map((x) => x.userId);
    expect(ids).toContain(m);
    expect(ids).not.toContain(gone);
    expect(await tier(gone)).toBeUndefined();
  });

  it('memberships and history go with the account and are in the export', async () => {
    db.clock.set('2027-09-15T12:00:00Z');
    const me = await db.createUser();
    await club(me);
    await day('2027-09-02', [[me, 10]]);
    db.clock.set('2027-09-30T23:00:00Z');
    await job();
    const exp = await db.rpc<{ leagues: unknown[]; leagueHistory: unknown[] }>(
      me,
      'export_my_data',
      {},
    );
    expect(exp.leagues).toEqual([{ lang: 'sv', tier: 'silver' }]);
    expect(exp.leagueHistory).toEqual([
      { lang: 'sv', season: '2027-09', tier: 'bronze', points: 10, rank: 1, outcome: 'promoted' },
    ]);
    await db.sql('delete from profiles where id = $1', [me]);
    expect(
      await db.sql(
        `select (select count(*) from league_members where user_id = $1)::int
              + (select count(*) from league_history where user_id = $1)::int as n`,
        [me],
      ),
    ).toEqual([{ n: 0 }]);
  });
});
