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

const summary = async () =>
  Object.fromEntries(
    (await db.asService((q) => q('select metric, value from public.health_summary'))).map((r) => [
      r['metric'] as string,
      Number(r['value']),
    ]),
  );

describe('health_summary view (BJ-320, NFR-OBS-3)', () => {
  it('counts open rooms, the week’s activity, open reports and failed cron runs', async () => {
    db.clock.set('2026-12-10T12:00:00Z');
    const host = await db.createUser({ nickname: 'Hemlig' });
    const target = await db.createUser();
    await db.rpc(host, 'create_room', { settings: {} });
    await db.rpc(host, 'report_player', { targetId: target, reason: 'chat', snapshot: 'elakt' });
    await db.sql(
      `insert into usage_daily (date, rooms_created, games_started, rounds_completed) values
         ('2026-12-01', 100, 100, 100), ('2026-12-04', 5, 3, 9)
       on conflict (date) do update set rooms_created = excluded.rooms_created,
         games_started = excluded.games_started, rounds_completed = excluded.rounds_completed`,
    );
    await db.sql(
      `insert into cron.job_run_details (jobid, command, status, start_time) values
         (1, 'select bj.sweep_rooms()', 'failed', '2026-12-09T10:00:00Z'),
         (1, 'select bj.sweep_rooms()', 'succeeded', '2026-12-09T10:01:00Z'),
         (2, 'select bj.daily_job()', 'failed', '2026-11-30T10:00:00Z')`,
    );

    const s = await summary();
    expect(s).toMatchObject({
      open_rooms: 1,
      open_reports: 1,
      cron_failed_runs_7d: 1,
      cron_runs_7d: 2,
    });
    // Usage of the last 7 days (12-04 to 12-10) plus today's live counters (1 room created).
    expect(s['rooms_created_7d']).toBe(6);
    expect(s['games_started_7d']).toBe(3);
    expect(s['rounds_completed_7d']).toBe(9);

    // Counts only: no nicknames, ids or report text anywhere.
    const raw = JSON.stringify(await db.asService((q) => q('select * from public.health_summary')));
    for (const secret of ['Hemlig', 'elakt', host, target]) expect(raw).not.toContain(secret);
  });

  it('is readable by the service role only', async () => {
    const u = await db.createUser();
    await expect(db.asUser(u, (q) => q('select * from public.health_summary'))).rejects.toThrow(
      /permission denied/,
    );
    await expect(db.asAnon((q) => q('select * from public.health_summary'))).rejects.toThrow(
      /permission denied/,
    );
  });
});
