import { randomUUID } from 'node:crypto';
import { failure } from './helpers/errors';
import { openTestDb } from './helpers/testdb';
import type { TestDb } from './helpers/testdb';

// BJ-405 · the daily challenge cannot be farmed: rarity hidden until final, a time limit from Start.

let db: TestDb;
beforeAll(async () => {
  db = await openTestDb();
  const rows = await db.sql<{ dict: string }>(
    `select dict from (select distinct dict from category_library
      where lang = 'sv' and dict is not null and pack_id is null and season_id is null) x
      order by dict collate "C" limit 9`,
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
afterEach(() => db.clock.reset());

interface Result {
  answers: { text: string; valid: boolean; points: number }[];
  total: number;
  rank: number | null;
  final: boolean;
}
interface Board {
  top: { rank: number; points: number }[];
  me: unknown;
  friends: unknown[];
  final: boolean;
}

const start = (uid: string) => db.rpc<{ date: string }>(uid, 'get_daily', { start: true });
const submit = (uid: string, date: string, answers = ['bxa', 'bxq']) =>
  db.rpc<Result>(uid, 'submit_daily', { date, answers, idempotencyKey: randomUUID() });

describe('daily challenge fairness (BJ-405)', () => {
  it('shows an intermediate total, rank and board; per-answer points only once final (BJ-415)', async () => {
    db.clock.set('2026-11-12T10:00:00Z');
    const a = await db.createUser();
    const { date } = await start(a);
    const r = await submit(a, date);
    expect(r).toMatchObject({ total: 4, rank: 1, final: false });
    expect(r.answers).toEqual([
      { text: 'bxa', valid: true, points: 0 },
      { text: 'bxq', valid: false, points: 0 },
    ]);
    const b = await db.createUser();
    const live = await db.rpc<Board>(b, 'get_daily_leaderboard', { date });
    expect(live.final).toBe(false);
    expect(live.me).toBeNull();
    expect(live.top).toHaveLength(1);
    expect(live.top[0]).toMatchObject({ rank: 1, points: 4 });
    db.clock.set('2026-11-13T10:00:00Z');
    await db.sql('select bj.daily_job()');
    const after = await db.rpc<{ result: Result }>(a, 'get_daily', {});
    expect(after.result).toBeUndefined(); // a new day
    const board = await db.rpc<Board>(b, 'get_daily_leaderboard', { date });
    expect(board.final).toBe(true);
    expect(board.top).toHaveLength(1);
    const [frozen] = await db.sql<{ r: Result }>('select bj.daily_result($1, $2) as r', [date, a]);
    expect(frozen?.r).toMatchObject({ total: 4, rank: 1, final: true });
  });

  it("tells the app when today's attempt started, so it resumes or says it is used (BJ-472)", async () => {
    db.clock.set('2026-11-20T10:00:00Z');
    const uid = await db.createUser();
    const before = await db.rpc<{ startedAt?: string }>(uid, 'get_daily', {});
    expect(before.startedAt).toBeUndefined();
    const first = await db.rpc<{ startedAt?: string }>(uid, 'get_daily', { start: true });
    expect(Date.parse(first.startedAt ?? '')).toBe(Date.parse('2026-11-20T10:00:00Z'));
    db.clock.set('2026-11-20T10:00:30Z');
    const running = await db.rpc<{ secondsLeft?: number }>(uid, 'get_daily', {});
    expect(running.secondsLeft).toBe(60);
    // A later Start keeps the first time: one attempt a day.
    db.clock.set('2026-11-20T13:00:00Z');
    const again = await db.rpc<{ startedAt?: string; secondsLeft?: number }>(uid, 'get_daily', {
      start: true,
    });
    expect(Date.parse(again.startedAt ?? '')).toBe(Date.parse('2026-11-20T10:00:00Z'));
    expect(again.secondsLeft).toBe(0);
    const plain = await db.rpc<{ startedAt?: string }>(uid, 'get_daily', {});
    expect(plain.startedAt).toBe(again.startedAt);
    // Once played, the result is what counts.
    db.clock.set('2026-11-21T10:00:00Z');
    const other = await db.createUser();
    const { date } = await start(other);
    await submit(other, date);
    const done = await db.rpc<{ startedAt?: string; played: boolean }>(other, 'get_daily', {});
    expect(done.played).toBe(true);
    expect(done.startedAt).toBeUndefined();
    expect(done).not.toHaveProperty('secondsLeft');
  });

  it('records the start only when asked, and only once', async () => {
    db.clock.set('2026-11-14T10:00:00Z');
    const uid = await db.createUser();
    await db.rpc(uid, 'get_daily', {});
    expect(await db.sql('select 1 from daily_starts where user_id = $1', [uid])).toHaveLength(0);
    const { date } = await start(uid);
    db.clock.set('2026-11-14T10:00:50Z');
    await start(uid);
    const [row] = await db.sql<{ s: Date }>(
      'select started_at as s from daily_starts where user_id = $1',
      [uid],
    );
    expect(row?.s.toISOString()).toBe('2026-11-14T10:00:00.000Z');
    expect(date).toBe('2026-11-14');
  });

  it('refuses a submission without a start, and one more than 90 + 10 s after it', async () => {
    db.clock.set('2026-11-15T10:00:00Z');
    const lazy = await db.createUser();
    const { date } = await db.rpc<{ date: string }>(lazy, 'get_daily', {});
    expect(
      await failure(db, lazy, 'submit_daily', { date, answers: [], idempotencyKey: randomUUID() }),
    ).toEqual({ code: 'wrong_state', detail: null });

    const slow = await db.createUser();
    await start(slow);
    db.clock.set('2026-11-15T10:01:40Z'); // exactly 100 s: still accepted
    expect((await submit(slow, date)).final).toBe(false);

    const slower = await db.createUser();
    db.clock.set('2026-11-15T10:00:00Z');
    await start(slower);
    db.clock.set('2026-11-15T10:01:40.001Z');
    expect(
      await failure(db, slower, 'submit_daily', {
        date,
        answers: [],
        idempotencyKey: randomUUID(),
      }),
    ).toEqual({ code: 'too_late', detail: null });
  });

  it('old starts are dropped by the daily job after 7 days', async () => {
    db.clock.set('2026-11-16T10:00:00Z');
    const uid = await db.createUser();
    await start(uid);
    db.clock.set('2026-11-23T10:00:01Z');
    await db.sql('select bj.daily_job()');
    expect(await db.sql('select 1 from daily_starts where user_id = $1', [uid])).toHaveLength(0);
  });
});
