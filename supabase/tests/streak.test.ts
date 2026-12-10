import { randomUUID } from 'node:crypto';
import { openTestDb } from './helpers/testdb';
import type { TestDb } from './helpers/testdb';

let db: TestDb;

beforeAll(async () => {
  db = await openTestDb();
  // Fixture dictionaries so a daily challenge can be generated (letter B).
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

interface Daily {
  date: string;
  result?: { streak: number };
}

/** Plays the daily challenge at `now` and returns the streak in the result. */
async function play(uid: string, now: string): Promise<number | undefined> {
  db.clock.set(now);
  const { date } = await db.rpc<Daily>(uid, 'get_daily', { start: true });
  const r = await db.rpc<{ streak: number }>(uid, 'submit_daily', {
    date,
    answers: ['bxa'],
    idempotencyKey: randomUUID(),
  });
  return r.streak;
}
async function streakAt(uid: string, now: string) {
  db.clock.set(now);
  return (await db.sql<{ s: number }>('select bj.daily_streak($1) as s', [uid]))[0]?.s;
}

describe('daily streak (BJ-215)', () => {
  it('counts consecutive Stockholm days, across a DST switch', async () => {
    const uid = await db.createUser();
    expect(await streakAt(uid, '2026-03-27T12:00:00Z')).toBe(0);
    expect(await play(uid, '2026-03-27T22:59:00Z')).toBe(1); // 23:59 CET, 27 Mar
    expect(await play(uid, '2026-03-28T12:00:00Z')).toBe(2); // 28 Mar
    expect(await play(uid, '2026-03-28T23:00:00Z')).toBe(3); // 00:00 CET, 29 Mar (switch day)
    expect(await streakAt(uid, '2026-03-29T21:59:59Z')).toBe(3); // 23:59:59 CEST, 29 Mar
    expect(await play(uid, '2026-03-29T22:00:00Z')).toBe(4); // 00:00 CEST, 30 Mar
  });

  it('a played day counts until the next day ends; a missed day resets to 0', async () => {
    const uid = await db.createUser();
    expect(await play(uid, '2026-11-10T12:00:00Z')).toBe(1);
    expect(await play(uid, '2026-11-11T12:00:00Z')).toBe(2);
    // Next day, not played yet: the streak still stands.
    expect(await streakAt(uid, '2026-11-12T22:59:59Z')).toBe(2); // 23:59:59 on 12 Nov
    // 13 Nov: 12 Nov was missed.
    expect(await streakAt(uid, '2026-11-12T23:00:00Z')).toBe(0);
    expect(await play(uid, '2026-11-13T12:00:00Z')).toBe(1);
  });

  it('get_daily shows the current streak; it survives deleting old daily answers', async () => {
    const uid = await db.createUser();
    await play(uid, '2026-12-01T12:00:00Z');
    await play(uid, '2026-12-02T12:00:00Z');
    await db.sql('delete from daily_answers where user_id = $1', [uid]);
    expect(await streakAt(uid, '2026-12-03T12:00:00Z')).toBe(2);
    expect(await play(uid, '2026-12-03T12:00:00Z')).toBe(3);
    const d = await db.rpc<Daily>(uid, 'get_daily', {});
    expect(d.result?.streak).toBe(3);
  });

  it('is deleted with the account and not readable by clients', async () => {
    const uid = await db.createUser();
    await play(uid, '2026-12-04T12:00:00Z');
    await expect(db.asUser(uid, (q) => q('select * from daily_streaks'))).rejects.toThrow(
      /permission denied/,
    );
    await db.sql('delete from auth.users where id = $1', [uid]);
    expect(await db.sql('select * from daily_streaks where user_id = $1', [uid])).toEqual([]);
  });
});
