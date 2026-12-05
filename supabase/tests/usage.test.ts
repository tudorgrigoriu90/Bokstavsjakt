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

interface Row {
  metric: string;
  used: string;
  limit_value: string;
  percent: string;
  alert: boolean;
}
const view = () =>
  db.asService((q) =>
    q(
      'select metric, used, limit_value, percent, alert from public.usage_vs_limits order by metric',
    ),
  ) as Promise<Row[]>;

describe('usage_daily job and usage_vs_limits (BJ-311, NFR-SCALE-3)', () => {
  it('writes yesterday’s row: DB size, realtime messages per receiver, active users', async () => {
    // A room of 3 seated players that got 2 broadcasts yesterday (Stockholm) and 1 today.
    db.clock.set('2026-12-09T12:00:00Z');
    const host = await db.createUser();
    const s = await db.rpc<{ room: { id: string; code: string } }>(host, 'create_room', {
      settings: {},
    });
    for (let i = 0; i < 2; i++) {
      await db.rpc(await db.createUser(), 'join_room', { code: s.room.code });
    }
    await db.sql('delete from realtime.messages');
    await db.sql(
      `insert into realtime.messages (topic, event, payload, inserted_at) values
         ($1, 'x', '{}', '2026-12-09T08:00:00Z'), ($1, 'x', '{}', '2026-12-09T22:30:00Z'),
         ($1, 'x', '{}', '2026-12-09T23:30:00Z'), ('other:topic', 'x', '{}', '2026-12-09T09:00:00Z')`,
      [`room:${s.room.id}`],
    );

    db.clock.set('2026-12-10T00:23:00Z');
    const [r] = await db.sql<{ r: { date: string } }>('select bj.usage_job() as r');
    expect(r?.r).toMatchObject({ date: '2026-12-09' });
    const [row] = await db.sql<{
      rooms_created: number;
      realtime_messages: string;
      active_users: number;
      db_size_bytes: string;
    }>(`select * from usage_daily where date = '2026-12-09'`);
    expect(row?.rooms_created).toBe(1);
    // 22:30 UTC is still the 9th in Stockholm; 23:30 UTC is the 10th. 2 room broadcasts × 3
    // receivers, plus 1 for the broadcast to a topic without a room.
    expect(Number(row?.realtime_messages)).toBe(7);
    expect(row?.active_users).toBe(3);
    expect(Number(row?.db_size_bytes)).toBeGreaterThan(0);

    // Idempotent: a second run gives the same row.
    await db.sql('select bj.usage_job()');
    const [again] = await db.sql<{ realtime_messages: string; active_users: number }>(
      `select realtime_messages, active_users from usage_daily where date = '2026-12-09'`,
    );
    expect(again).toMatchObject({ realtime_messages: '7', active_users: 3 });
  });

  it('the view shows each free-tier limit in % and flags ≥ 70 %', async () => {
    await db.sql('delete from usage_daily');
    await db.sql('delete from usage_active_users');
    await db.sql(
      `update app_config set value = '{"dbSizeBytes": 1000, "realtimeMessagesPerMonth": 100,
         "monthlyActiveUsers": 10, "alertPercent": 70}' where key = 'free_tier'`,
    );
    await db.sql(
      `insert into usage_daily (date, realtime_messages, db_size_bytes) values
         ('2026-10-30', 50, 100), ('2026-11-20', 30, 600), ('2026-12-01', 25, 700)
       on conflict (date) do update set realtime_messages = excluded.realtime_messages,
         db_size_bytes = excluded.db_size_bytes`,
    );
    db.clock.set('2026-12-01T12:00:00Z');
    const users = await Promise.all([1, 2, 3, 4, 5, 6, 7].map(() => db.createUser()));
    await db.sql(
      `insert into usage_active_users (month, user_id) select '2026-12-01', u from unnest($1::uuid[]) u
       on conflict do nothing`,
      [users],
    );
    const rows = await view();
    // Latest DB size; messages of the last 30 days up to the latest row (10-30 is outside);
    // MAU of the latest row's month.
    expect(rows.find((r) => r.metric === 'db_size')).toMatchObject({
      used: '700',
      limit_value: '1000',
      percent: '70.0',
      alert: true,
    });
    expect(rows.find((r) => r.metric === 'realtime_messages')).toMatchObject({
      used: '55',
      percent: '55.0',
      alert: false,
    });
    expect(rows.find((r) => r.metric === 'monthly_active_users')).toMatchObject({
      used: '7',
      percent: '70.0',
      alert: true,
    });
  });

  it('active users are kept per month only, and the view is for the service role only', async () => {
    const u = await db.createUser();
    await db.sql(`insert into usage_active_users (month, user_id) values ('2026-01-01', $1)`, [u]);
    db.clock.set('2026-12-10T00:23:00Z');
    await db.sql('select bj.usage_job()');
    expect(await db.sql(`select 1 from usage_active_users where month = '2026-01-01'`)).toEqual([]);
    await expect(db.asUser(u, (q) => q('select * from public.usage_vs_limits'))).rejects.toThrow(
      /permission denied/,
    );
    await expect(db.asAnon((q) => q('select * from public.usage_daily'))).rejects.toThrow(
      /permission denied/,
    );
    expect(
      await db.sql(`select schedule, command from cron.job where jobname = 'bj-usage'`),
    ).toEqual([{ schedule: '23 0 * * *', command: 'select bj.usage_job()' }]);
  });
});
