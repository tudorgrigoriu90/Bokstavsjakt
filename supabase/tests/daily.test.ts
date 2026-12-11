import { randomUUID } from 'node:crypto';
import { failure } from './helpers/errors';
import { openTestDb } from './helpers/testdb';
import type { TestDb } from './helpers/testdb';

let db: TestDb;
let dicts: string[] = [];

interface Category {
  id: string | null;
  name: string;
  custom: boolean;
  dict: string | null;
}
interface DailyResult {
  date: string;
  letter: string;
  answers: { text: string; valid: boolean; points: number }[];
  total: number;
  rank: number | null;
  players: number;
  streak: number;
}
interface Daily {
  date: string;
  letter: string;
  categories: Category[];
  played: boolean;
  result?: DailyResult;
}

/**
 * Fixture dictionaries: 9 library dicts with words on B (enough for a challenge), only 2 with
 * words on A, so B is the only possible letter.
 */
beforeAll(async () => {
  db = await openTestDb();
  const rows = await db.sql<{ dict: string }>(
    `select dict from (select distinct dict from category_library
      where lang = 'sv' and dict is not null and pack_id is null and season_id is null) x
      order by dict collate "C" limit 9`,
  );
  dicts = rows.map((r) => r.dict);
  expect(dicts).toHaveLength(9);
  for (const [i, d] of dicts.entries()) {
    for (const w of ['bxa', 'bxb', 'bxc', 'bxd', 'bxe', `b${i}ord`]) {
      await db.sql(
        `insert into dictionary_entries (lang, dict, normalized) values ('sv', $1, $2)`,
        [d, w],
      );
    }
    if (i < 2) {
      await db.sql(
        `insert into dictionary_entries (lang, dict, normalized) values ('sv', $1, 'axa'), ('sv', $1, 'axb'), ('sv', $1, 'axc')`,
        [d],
      );
    }
  }
});
afterAll(async () => {
  await db.close();
});
afterEach(() => {
  db.clock.reset();
});

const getDaily = (uid: string) => db.rpc<Daily>(uid, 'get_daily', { start: true });
const submit = (uid: string, date: string, answers: string[], idempotencyKey = randomUUID()) =>
  db.rpc<DailyResult>(uid, 'submit_daily', { date, answers, idempotencyKey });

describe('daily challenge generation (BJ-212)', () => {
  it('creates one challenge per Stockholm day: a letter and 8 dictionary-backed categories', async () => {
    db.clock.set('2026-11-02T09:00:00Z');
    const uid = await db.createUser();
    const d = await getDaily(uid);
    expect(d.date).toBe('2026-11-02');
    expect(d.letter).toBe('B');
    expect(d.played).toBe(false);
    expect(d.result).toBeUndefined();
    expect(d.categories).toHaveLength(8);
    expect(new Set(d.categories.map((c) => c.id)).size).toBe(8);
    for (const c of d.categories) {
      expect(c.custom).toBe(false);
      expect(dicts).toContain(c.dict);
    }
    // Same challenge for everyone, and the job re-run is a no-op.
    await db.sql('select bj.daily_job()');
    expect(await getDaily(await db.createUser())).toEqual(d);
  });

  it('the job prepares today and tomorrow and is scheduled with pg_cron', async () => {
    db.clock.set('2026-11-10T22:30:00Z'); // 23:30 in Stockholm
    await db.sql('select bj.daily_job()');
    const dates = await db.sql<{ d: string }>(
      `select to_char(date, 'YYYY-MM-DD') as d from daily_challenges
        where date between '2026-11-10' and '2026-11-12' order by date`,
    );
    expect(dates.map((r) => r.d)).toEqual(['2026-11-10', '2026-11-11']);
    const [job] = await db.sql<{ command: string }>(
      `select command from cron.job where jobname = 'bj-daily'`,
    );
    expect(job?.command).toBe('select bj.daily_job()');
  });

  it.each([
    ['2026-03-28T22:59:59Z', '2026-03-28'], // 23:59:59 CET
    ['2026-03-28T23:00:00Z', '2026-03-29'], // 00:00 CET
    ['2026-03-29T21:59:59Z', '2026-03-29'], // 23:59:59 CEST (after the switch)
    ['2026-03-29T22:00:00Z', '2026-03-30'],
    ['2026-10-24T21:59:59Z', '2026-10-24'], // 23:59:59 CEST
    ['2026-10-24T22:00:00Z', '2026-10-25'],
    ['2026-10-25T22:59:59Z', '2026-10-25'], // 23:59:59 CET (after the switch)
    ['2026-10-25T23:00:00Z', '2026-10-26'],
  ])('at %s the Stockholm day is %s', async (now, date) => {
    db.clock.set(now);
    expect((await getDaily(await db.createUser())).date).toBe(date);
  });
});

describe('submit_daily (BJ-212)', () => {
  it('scores valid dictionary answers; one attempt per user and day', async () => {
    // A day no earlier test's job has already finalised (that job prepared 3 Nov as "tomorrow").
    db.clock.set('2026-11-26T08:00:00Z');
    const uid = await db.createUser();
    const { date } = await getDaily(uid);
    const key = randomUUID();
    const r = await submit(uid, date, ['Bxa', 'bxb', 'Axa', '', '  BXC ', 'Bxz'], key);
    expect(r).toEqual({
      date,
      letter: 'B',
      answers: [
        // Points, total and rank stay hidden until the day is final (BJ-405).
        { text: 'Bxa', valid: true, points: 0 },
        { text: 'bxb', valid: true, points: 0 },
        { text: 'Axa', valid: false, points: 0 }, // in a dictionary, but the wrong letter
        { text: '', valid: false, points: 0 },
        { text: '  BXC ', valid: true, points: 0 }, // normalised like the game
        { text: 'Bxz', valid: false, points: 0 },
      ],
      total: 12, // intermediate (BJ-415); the points per answer stay hidden
      rank: 1,
      players: 1,
      streak: expect.any(Number) as number,
      final: false,
    });
    const [scored] = await db.sql<{ r: DailyResult }>('select bj.daily_scored($1::date, $2) as r', [
      date,
      uid,
    ]);
    expect(scored?.r.answers.map((a) => a.points)).toEqual([4, 4, 0, 0, 4, 0]);
    expect(scored?.r).toMatchObject({ total: 12, rank: 1 });
    // Same key again: the same result (retry), not an error.
    expect(await submit(uid, date, ['other'], key)).toEqual(r);
    // A new attempt → already_played.
    expect(
      await failure(db, uid, 'submit_daily', { date, answers: [], idempotencyKey: randomUUID() }),
    ).toEqual({ code: 'already_played', detail: null });
    const again = await getDaily(uid);
    expect(again.played).toBe(true);
    expect(again.result).toEqual(r);
  });

  it('a stale or future date → wrong_day', async () => {
    db.clock.set('2026-11-04T23:30:00Z'); // 00:30 on 5 Nov in Stockholm
    const uid = await db.createUser();
    await getDaily(uid);
    for (const date of ['2026-11-04', '2026-11-06']) {
      expect(
        await failure(db, uid, 'submit_daily', { date, answers: [], idempotencyKey: randomUUID() }),
      ).toEqual({ code: 'wrong_day', detail: null });
    }
  });

  it('rarity 10 / 7 / 4 with exact 5 % and 20 % giving 7; recalculated as more play', async () => {
    db.clock.set('2026-11-05T12:00:00Z');
    const users = await Promise.all(Array.from({ length: 20 }, () => db.createUser()));
    const { date } = await getDaily(users[0] ?? '');
    // Category 0: 'bxa' by 1 player (5 %), 'bxb' by 4 (20 %), 'bxc' by 5 (25 %), rest empty.
    const answerOf = (i: number) => (i === 0 ? 'bxa' : i <= 4 ? 'bxb' : i <= 9 ? 'bxc' : '');
    for (const [i, u] of users.entries()) {
      await getDaily(u); // Start (BJ-405)
      await submit(u, date, [answerOf(i)]);
    }
    // The live score finalisation freezes (players only see it once the day is final, BJ-405).
    const scored = async (i: number) =>
      (
        await db.sql<{ r: DailyResult }>('select bj.daily_scored($1::date, $2) as r', [
          date,
          users[i],
        ])
      )[0]?.r;
    const points = async (i: number) => (await scored(i))?.answers[0]?.points;
    expect(await points(0)).toBe(7);
    expect(await points(1)).toBe(7);
    expect(await points(5)).toBe(4);
    expect(await points(10)).toBe(0);
    // A 21st player makes 'bxa' rarer than 5 %.
    const late = await db.createUser();
    await getDaily(late);
    await submit(late, date, ['']);
    expect(await points(0)).toBe(10);
    expect(await scored(0)).toMatchObject({ total: 10, rank: 1, players: 21 });
    // Ties share a rank (competition ranking): the four 'bxb' players are 2nd.
    expect(await scored(1)).toMatchObject({ total: 7, rank: 2 });
    expect(await scored(5)).toMatchObject({ total: 4, rank: 6 });
    expect(await scored(12)).toMatchObject({ total: 0, rank: 11 });
  });

  it('results are frozen at day end', async () => {
    db.clock.set('2026-11-06T12:00:00Z');
    const a = await db.createUser();
    const { date } = await getDaily(a);
    await submit(a, date, ['bxd']);
    db.clock.set('2026-11-06T23:01:01Z'); // 00:01:01 on 7 Nov in Stockholm (after the 60 s grace)
    await db.sql('select bj.daily_job()');
    const [row] = await db.sql<{ f: Date | null; score: number | null }>(
      `select c.finalized_at as f, a.score from daily_challenges c
         join daily_answers a on a.date = c.date where c.date = $1 and a.user_id = $2`,
      [date, a],
    );
    expect(row?.f).not.toBeNull();
    expect(row?.score).toBe(4);
    // Later stats changes (e.g. a deleted account) no longer move the frozen result.
    await db.sql(`update daily_stats set count = 100 where date = $1`, [date]);
    const [stored] = await db.sql<{ result: DailyResult }>(
      `select result from daily_answers where date = $1 and user_id = $2`,
      [date, a],
    );
    expect(stored?.result).toMatchObject({ total: 4, rank: 1, players: 1 });
    expect(await db.sql("select bj.daily_result($1, $2) -> 'total' as t", [date, a])).toEqual([
      { t: 4 },
    ]);
  });

  it.each([
    [{ date: 'x', answers: [] }, { field: 'date' }],
    [{ answers: 'x' }, { field: 'answers' }],
    [{ answers: Array(9).fill('b') }, { field: 'answers' }],
    [{ answers: ['b'.repeat(41)] }, { field: 'answers' }],
    [{ answers: [3] }, { field: 'answers' }],
  ])('invalid %j → invalid_payload %j', async (over, detail) => {
    db.clock.set('2026-11-08T12:00:00Z');
    const uid = await db.createUser();
    const { date } = await getDaily(uid);
    const p = { date, idempotencyKey: randomUUID(), ...over };
    expect(await failure(db, uid, 'submit_daily', p)).toEqual({ code: 'invalid_payload', detail });
  });

  it('clients cannot read the daily tables directly', async () => {
    const uid = await db.createUser();
    for (const t of ['daily_answers', 'daily_stats', 'daily_challenges']) {
      await expect(db.asUser(uid, (q) => q(`select * from ${t}`))).rejects.toThrow(
        /permission denied/,
      );
    }
  });
});
