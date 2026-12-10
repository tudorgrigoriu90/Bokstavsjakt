import { randomUUID } from 'node:crypto';
import { openTestDb } from './helpers/testdb';
import type { TestDb } from './helpers/testdb';

let db: TestDb;
beforeAll(async () => {
  db = await openTestDb();
  await db.sql(
    `insert into dictionary_entries (lang, dict, normalized)
     select 'sv', dict, w from (select distinct dict from category_library
       where lang = 'sv' and dict is not null and pack_id is null and season_id is null) d,
       unnest(array['bxa', 'bxb', 'bxc']) w
     on conflict do nothing`,
  );
});
afterAll(async () => {
  await db.close();
});
afterEach(() => db.clock.reset());

const NOW = Date.parse('2026-12-20T12:00:00Z');
const ago = (hours: number) => new Date(NOW - hours * 3600_000).toISOString();

/** A closed room whose game ended (or, without a game, which closed) `hours` ago, with a round. */
async function closedRoom(hours: number, withGame = true) {
  const host = await db.createUser();
  const s = await db.rpc<{ room: { id: string } }>(host, 'create_room', { settings: {} });
  const id = s.room.id;
  await db.sql(
    `insert into rounds (id, room_id, number, letter, categories, participants, state)
     values ($1, $2, 1, 'K', '[]', $3, 'DONE')`,
    [randomUUID(), id, [host]],
  );
  await db.sql(
    `update rooms set state = 'CLOSED', game_ended_at = $2, closed_at = $3 where id = $1`,
    [id, withGame ? ago(hours) : null, ago(withGame ? hours - 0.5 : hours)],
  );
  return id;
}

const exists = async (sql: string, params: unknown[]) => (await db.sql(sql, params)).length > 0;
const runJob = async () =>
  (await db.sql<{ r: Record<string, number> }>('select bj.retention_job() as r'))[0]?.r;

describe('retention jobs (BJ-310, NFR-PRIV-3)', () => {
  it('game content goes 24 h after the game ended; open rooms stay', async () => {
    db.clock.set(new Date(NOW - 48 * 3600_000));
    const openHost = await db.createUser();
    const open = (await db.rpc<{ room: { id: string } }>(openHost, 'create_room', { settings: {} }))
      .room.id;
    db.clock.reset();
    const old = await closedRoom(25);
    const recent = await closedRoom(23);
    const noGame = await closedRoom(25, false);
    await db.sql(`insert into stats_games (room_id, game_ended_at) values ($1, $2), ($3, $4)`, [
      old,
      ago(25),
      recent,
      ago(23),
    ]);

    db.clock.set(new Date(NOW));
    const r = await runJob();
    expect(r).toMatchObject({ rooms: 2 });
    const room = (id: string) => exists('select 1 from rooms where id = $1', [id]);
    expect(await room(old)).toBe(false);
    expect(await room(noGame)).toBe(false);
    expect(await room(recent)).toBe(true);
    expect(await room(open)).toBe(true);
    // Rounds go with their room; the stats ledger of a deleted room too.
    expect(await exists('select 1 from rounds where room_id = $1', [old])).toBe(false);
    expect(await exists('select 1 from stats_games where room_id = $1', [old])).toBe(false);
    expect(await exists('select 1 from stats_games where room_id = $1', [recent])).toBe(true);
  });

  it('daily answers are deleted after 7 days; the daily aggregates stay', async () => {
    const me = await db.createUser();
    const dates: string[] = [];
    for (const day of ['2026-12-12T12:00:00Z', '2026-12-13T12:00:00Z']) {
      db.clock.set(day);
      const { date } = await db.rpc<{ date: string }>(me, 'get_daily', { start: true });
      await db.rpc(me, 'submit_daily', { date, answers: ['bxa'], idempotencyKey: randomUUID() });
      dates.push(date);
    }
    db.clock.set(new Date(NOW));
    expect(await runJob()).toMatchObject({ dailyAnswers: 1 });
    const answered = async (d: string | undefined) =>
      exists('select 1 from daily_answers where date = $1 and user_id = $2', [d, me]);
    expect(await answered(dates[0])).toBe(false); // 8 days ago
    expect(await answered(dates[1])).toBe(true); // 7 days ago (same cut-off as export_my_data)
    expect(await exists('select 1 from daily_challenges where date = $1', [dates[0]])).toBe(true);
    // The streak counter is stored apart and survives.
    expect(await exists('select 1 from daily_streaks where user_id = $1', [me])).toBe(true);
  });

  it('reports and their snapshots go after 90 days; co-player pairs after 30', async () => {
    const a = await db.createUser();
    const b = await db.createUser();
    const c = await db.createUser();
    const [oldReport, newReport] = [randomUUID(), randomUUID()];
    await db.sql(
      `insert into moderation_reports (id, reporter_id, target_id, reason, snapshot, created_at)
       values ($1, $3, $4, 'chat', '"gammalt"', $5), ($2, $3, $4, 'chat', '"nytt"', $6)`,
      [oldReport, newReport, a, b, ago(91 * 24), ago(89 * 24)],
    );
    await db.sql(
      `insert into co_players (user_id, co_player_id, last_played_at) values ($1, $2, $4), ($1, $3, $5)`,
      [a, b, c, ago(31 * 24), ago(29 * 24)],
    );
    db.clock.set(new Date(NOW));
    expect(await runJob()).toMatchObject({ reports: 1, coPlayers: 1 });
    expect(
      await db.sql(
        'select id, snapshot from moderation_reports where target_id = $1 order by created_at',
        [b],
      ),
    ).toEqual([{ id: newReport, snapshot: 'nytt' }]);
    expect(await db.sql('select co_player_id from co_players where user_id = $1', [a])).toEqual([
      { co_player_id: c },
    ]);
  });

  it('housekeeping rows go after 48 h; rows of deleted accounts are purged', async () => {
    const me = await db.createUser();
    const gone = randomUUID(); // an account removed outside delete_my_data (e.g. the dashboard)
    await db.sql(
      `insert into rate_limit_events (user_id, action, created_at) values ($1, 'old', $3), ($1, 'new', $4), ($2, 'gone', $4)`,
      [me, gone, ago(49), ago(1)],
    );
    await db.sql(
      `insert into idempotency_keys (user_id, rpc, key, response, created_at)
       values ($1, 'x', 'old', '{}', $3), ($1, 'x', 'new', '{}', $4), ($2, 'x', 'gone', '{}', $4)`,
      [me, gone, ago(49), ago(1)],
    );
    await db.sql(
      `insert into entitlement_log (user_id, product_id, event_type, active) values ($1, 'pro', 'X', true), ($2, 'pro', 'X', true)`,
      [me, gone],
    );
    db.clock.set(new Date(NOW));
    expect(await runJob()).toMatchObject({ rateLimitEvents: 1, idempotencyKeys: 1, orphans: 3 });
    expect(
      await db.sql('select action from rate_limit_events where user_id in ($1, $2)', [me, gone]),
    ).toEqual([{ action: 'new' }]);
    expect(
      await db.sql('select key from idempotency_keys where user_id in ($1, $2)', [me, gone]),
    ).toEqual([{ key: 'new' }]);
    expect(
      await db.sql('select user_id from entitlement_log where user_id in ($1, $2)', [me, gone]),
    ).toEqual([{ user_id: me }]);
  });

  it('is idempotent and scheduled daily with pg_cron', async () => {
    db.clock.set(new Date(NOW));
    await runJob();
    expect(await runJob()).toEqual({
      rooms: 0,
      dailyAnswers: 0,
      reports: 0,
      coPlayers: 0,
      statsGames: 0,
      rateLimitEvents: 0,
      idempotencyKeys: 0,
      orphans: 0,
      anonymousUsers: 0,
      cronRuns: 0,
      answerFrequency: 0,
    });
    expect(
      await db.sql(`select schedule, command from cron.job where jobname = 'bj-retention'`),
    ).toEqual([{ schedule: '17 3 * * *', command: 'select bj.retention_job()' }]);
  });

  it('anonymous accounts inactive for 180 days without purchases are deleted (BJ-392)', async () => {
    const stale = await db.createUser();
    const active = await db.createUser();
    const buyer = await db.createUser();
    const logged = await db.createUser();
    const member = await db.createUser();
    for (const u of [stale, active, buyer, logged, member]) {
      await db.sql('update auth.users set created_at = $2 where id = $1', [u, ago(24 * 400)]);
      await db.sql('update profiles set last_active_at = $2 where id = $1', [u, ago(24 * 181)]);
    }
    await db.sql('update profiles set last_active_at = $2 where id = $1', [active, ago(24 * 179)]);
    await db.sql(
      `insert into entitlements (user_id, product_id, active) values ($1, 'pro', false)`,
      [buyer],
    );
    await db.sql(
      `insert into entitlement_log (user_id, product_id, event_type, active)
       values ($1, 'pro', 'INITIAL_PURCHASE', true)`,
      [logged],
    );
    // A signed-in (not anonymous) account is never removed by this rule.
    await db.sql('update auth.users set is_anonymous = false where id = $1', [member]);
    db.clock.set(new Date(NOW));
    expect((await runJob())?.anonymousUsers).toBe(1);
    const left = await db.sql<{ id: string }>('select id from auth.users where id = any($1)', [
      [stale, active, buyer, logged, member],
    ]);
    expect(left.map((r) => r.id).sort()).toEqual([active, buyer, logged, member].sort());
    expect(await exists('select 1 from profiles where id = $1', [stale])).toBe(false);
  });

  it('a request of a signed-in user refreshes last_active_at at most once a day (BJ-392)', async () => {
    const me = await db.createUser();
    await db.sql('update profiles set last_active_at = $2 where id = $1', [me, ago(24 * 100)]);
    db.clock.set(new Date(NOW));
    const hit = () =>
      db.asUser(me, async (q) => {
        await q(`select set_config('request.path', '/rpc/heartbeat', true),
                        set_config('request.method', 'POST', true)`);
        await q('select bj.pre_request()');
      });
    await hit();
    const seen = async () =>
      (await db.sql<{ t: Date }>('select last_active_at as t from profiles where id = $1', [me]))[0]
        ?.t;
    expect((await seen())?.toISOString()).toBe(new Date(NOW).toISOString());
    db.clock.set(new Date(NOW + 3600_000));
    await hit();
    expect((await seen())?.toISOString()).toBe(new Date(NOW).toISOString());
  });

  it('answers seen once leave answer_frequency after 30 days (BJ-392)', async () => {
    await db.sql(
      `insert into answer_frequency (category_id, normalized, count, first_seen_at) values
         ('ret_cat', 'once_old', 1, $1), ('ret_cat', 'twice_old', 2, $1), ('ret_cat', 'once_new', 1, $2)`,
      [ago(24 * 31), ago(24 * 29)],
    );
    db.clock.set(new Date(NOW));
    expect((await runJob())?.answerFrequency).toBe(1);
    const rows = await db.sql<{ normalized: string }>(
      `select normalized from answer_frequency where category_id = 'ret_cat' order by 1`,
    );
    expect(rows.map((r) => r.normalized)).toEqual(['once_new', 'twice_old']);
  });

  it('minute request counters go after an hour; longer windows stay two days (BJ-392)', async () => {
    const me = await db.createUser();
    await db.sql(
      `insert into request_counts (user_id, bucket, window_start, n) values
         ($1, 'all', $2, 1), ($1, 'rpc:heartbeat', $2, 1), ($1, 'own:export_my_data', $2, 1),
         ($1, 'all', $3, 1)`,
      [me, ago(2), ago(0.5)],
    );
    db.clock.set(new Date(NOW));
    expect(await db.sql('select bj.prune_request_counts() as n')).toEqual([{ n: 2 }]);
    const rows = await db.sql<{ bucket: string }>(
      'select bucket from request_counts where user_id = $1 order by 1',
      [me],
    );
    expect(rows.map((r) => r.bucket)).toEqual(['all', 'own:export_my_data']);
  });

  it('pg_cron run history older than 7 days is pruned (BJ-392)', async () => {
    await db.sql(
      `insert into cron.job_run_details (jobid, command, status, start_time, end_time) values
         (1, 'old', 'succeeded', $1, $1), (1, 'new', 'succeeded', $2, $2)`,
      [ago(24 * 8), ago(24 * 6)],
    );
    db.clock.set(new Date(NOW));
    expect((await runJob())?.cronRuns).toBe(1);
    expect(
      await db.sql(`select command from cron.job_run_details where command in ('old', 'new')`),
    ).toEqual([{ command: 'new' }]);
  });
});
