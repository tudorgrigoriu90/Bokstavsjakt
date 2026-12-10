import { randomUUID } from 'node:crypto';
import { openTestDb } from './helpers/testdb';
import type { TestDb } from './helpers/testdb';

/**
 * BJ-361 · One daily challenge, leaderboard and streak per country (OQ-70). Swedish days follow
 * Europe/Stockholm, Romanian days Europe/Bucharest (one hour ahead).
 */
let db: TestDb;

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
  categories: { id: string | null; name: string; dict: string | null }[];
  played: boolean;
  result?: DailyResult;
}
interface Board {
  top: { userId: string; points: number }[];
  me: { userId: string } | null;
}

/** Swedish dictionaries only have words on B, Romanian ones only on C: the letters must differ. */
beforeAll(async () => {
  db = await openTestDb();
  for (const [lang, letter] of [
    ['sv', 'b'],
    ['ro', 'c'],
  ] as const) {
    const rows = await db.sql<{ dict: string }>(
      `select distinct dict from category_library
        where lang = $1 and dict is not null and pack_id is null and season_id is null`,
      [lang],
    );
    expect(rows.length).toBeGreaterThanOrEqual(8);
    for (const { dict } of rows) {
      await db.sql(
        `insert into dictionary_entries (lang, dict, normalized)
         select $1, $2, $3 || w from unnest(array['xa', 'xb', 'xc', 'xd']) w
         on conflict do nothing`,
        [lang, dict, letter],
      );
    }
  }
});
afterAll(async () => {
  await db.close();
});
afterEach(() => db.clock.reset());

const getDaily = (uid: string, lang?: string) =>
  db.rpc<Daily>(uid, 'get_daily', lang ? { lang, start: true } : { start: true });
/** Presses Start (BJ-405), then submits. */
async function submit(uid: string, date: string, answers: string[], lang?: string) {
  await getDaily(uid, lang);
  return db.rpc<DailyResult>(uid, 'submit_daily', {
    date,
    answers,
    idempotencyKey: randomUUID(),
    ...(lang ? { lang } : {}),
  });
}
/** The board of a finished day (nothing is shown before the day is final, BJ-405). */
async function board(uid: string, date: string, lang?: string) {
  await db.sql('select bj.finalize_daily($1::date, $2)', [date, lang ?? 'sv']);
  return db.rpc<Board>(uid, 'get_daily_leaderboard', { date, ...(lang ? { lang } : {}) });
}

describe('daily challenge per country (BJ-361)', () => {
  it('gives Sweden and Romania separate challenges from their own library and pool', async () => {
    db.clock.set('2026-11-10T09:00:00Z');
    const uid = await db.createUser();
    const sv = await getDaily(uid);
    const ro = await getDaily(uid, 'ro');
    expect(sv.letter).toBe('B');
    expect(ro.letter).toBe('C');
    expect(await getDaily(uid, 'sv')).toEqual(sv);
    const roIds = (
      await db.sql<{ id: string }>(`select id from category_library where lang = 'ro'`)
    ).map((r) => r.id);
    for (const c of ro.categories) expect(roIds).toContain(c.id);
    expect(ro.categories.map((c) => c.id)).not.toEqual(sv.categories.map((c) => c.id));
  });

  it('starts the Romanian day at midnight Europe/Bucharest', async () => {
    // 22:30 UTC on 10 Nov: still 10 Nov in Stockholm (23:30), already 11 Nov in Bucharest.
    db.clock.set('2026-11-10T22:30:00Z');
    const uid = await db.createUser();
    expect((await getDaily(uid)).date).toBe('2026-11-10');
    expect((await getDaily(uid, 'ro')).date).toBe('2026-11-11');
    expect(
      await db.rpcError(uid, 'submit_daily', {
        date: '2026-11-10',
        answers: [],
        idempotencyKey: randomUUID(),
        lang: 'ro',
      }),
    ).toMatchObject({ code: 'wrong_day' });
  });

  it('scores Romanian answers without diacritics and keeps the countries apart', async () => {
    db.clock.set('2026-11-12T10:00:00Z');
    const a = await db.createUser();
    const b = await db.createUser();
    const ro = await getDaily(a, 'ro');
    // "Cxă" folds to "cxa" (OQ-69); the Swedish word is not Romanian.
    const r = await submit(a, ro.date, ['Cxă', 'bxa'], 'ro');
    expect(r.answers.map((x) => x.valid)).toEqual([true, false]);
    expect(r.players).toBe(1);
    // Playing Romania does not use up Sweden's attempt.
    const sv = await getDaily(a);
    expect(sv.played).toBe(false);
    await submit(a, sv.date, ['bxa'], 'sv');
    await submit(b, sv.date, ['bxb']);
    expect((await getDaily(a, 'ro')).played).toBe(true);
    expect(
      await db.rpcError(a, 'submit_daily', {
        date: ro.date,
        answers: [],
        idempotencyKey: randomUUID(),
        lang: 'ro',
      }),
    ).toMatchObject({ code: 'already_played' });

    const roBoard = await board(b, ro.date, 'ro');
    expect(roBoard.top.map((t) => t.userId)).toEqual([a]);
    expect(roBoard.me).toBeNull();
    const svBoard = await board(b, sv.date);
    expect(svBoard.top.map((t) => t.userId).sort()).toEqual([a, b].sort());
  });

  it('keeps one streak per country; stats show the best one', async () => {
    const uid = await db.createUser();
    for (const day of ['2026-11-20', '2026-11-21', '2026-11-22']) {
      db.clock.set(`${day}T10:00:00Z`);
      await submit(uid, day, [], 'ro');
    }
    db.clock.set('2026-11-22T11:00:00Z');
    const sv = await submit(uid, '2026-11-22', []);
    expect(sv.streak).toBe(1);
    expect((await getDaily(uid, 'ro')).result?.streak).toBe(3);
    const stats = await db.rpc<{ dailyStreak: number }>(uid, 'get_my_stats', {});
    expect(stats.dailyStreak).toBe(3);
  });

  it('the hourly job prepares and freezes both countries', async () => {
    db.clock.set('2026-11-25T10:00:00Z');
    await db.sql('select bj.daily_job()');
    const rows = await db.sql<{ lang: string; date: string }>(
      `select lang, to_char(date, 'YYYY-MM-DD') as date from daily_challenges
        where date >= '2026-11-25' order by lang, date`,
    );
    expect(rows).toEqual([
      { lang: 'ro', date: '2026-11-25' },
      { lang: 'ro', date: '2026-11-26' },
      { lang: 'sv', date: '2026-11-25' },
      { lang: 'sv', date: '2026-11-26' },
    ]);
    db.clock.set('2026-11-27T10:00:00Z');
    await db.sql('select bj.daily_job()');
    const open = await db.sql(
      `select lang from daily_challenges where date < '2026-11-27' and finalized_at is null`,
    );
    expect(open).toEqual([]);
  });

  it('rejects an unknown country', async () => {
    const uid = await db.createUser();
    expect(await db.rpcError(uid, 'get_daily', { lang: 'de' })).toMatchObject({
      code: 'invalid_payload',
      detail: '{"field": "lang"}',
    });
  });

  it('exports daily answers with their country', async () => {
    db.clock.set('2026-11-28T10:00:00Z');
    const uid = await db.createUser();
    await submit(uid, '2026-11-28', ['Cxa'], 'ro');
    const out = await db.rpc<{
      dailyAnswers: { lang: string; result: { total: number; final: boolean } }[];
    }>(uid, 'export_my_data', {});
    expect(out.dailyAnswers).toHaveLength(1);
    expect(out.dailyAnswers[0]?.lang).toBe('ro');
    // The day is not final yet: the export shows no points (BJ-405).
    expect(out.dailyAnswers[0]?.result).toMatchObject({ total: 0, final: false });
  });
});

describe('the daily job with a country that has no dictionaries yet', () => {
  it('skips that country and still prepares the others', async () => {
    db.clock.set('2026-12-02T10:00:00Z');
    await db.sql(`delete from dictionary_entries where lang = 'ro'`);
    await db.sql('select bj.daily_job()');
    const rows = await db.sql<{ lang: string }>(
      `select distinct lang from daily_challenges where date = '2026-12-03'`,
    );
    expect(rows).toEqual([{ lang: 'sv' }]);
    const uid = await db.createUser();
    expect(await db.rpcError(uid, 'get_daily', { lang: 'ro' })).toMatchObject({
      code: 'wrong_state',
    });
  });
});
