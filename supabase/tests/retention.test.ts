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
      const { date } = await db.rpc<{ date: string }>(me, 'get_daily', {});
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
    });
    expect(
      await db.sql(`select schedule, command from cron.job where jobname = 'bj-retention'`),
    ).toEqual([{ schedule: '17 3 * * *', command: 'select bj.retention_job()' }]);
  });
});
