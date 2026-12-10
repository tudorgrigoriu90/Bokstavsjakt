import { randomUUID } from 'node:crypto';
import { failure } from './helpers/errors';
import { openTestDb } from './helpers/testdb';
import type { TestDb } from './helpers/testdb';

let db: TestDb;
beforeAll(async () => {
  db = await openTestDb();
});
afterAll(async () => {
  await db.close();
});

/** Every base table of the app's schemas whose rows mention `id` anywhere (as text). */
async function tablesMentioning(id: string): Promise<string[]> {
  const tables = await db.sql<{ s: string; t: string }>(
    `select table_schema as s, table_name as t from information_schema.tables
      where table_schema in ('public', 'admin', 'auth') and table_type = 'BASE TABLE'
      order by 1, 2`,
  );
  const hits: string[] = [];
  for (const { s, t } of tables) {
    const [row] = await db.sql<{ n: number }>(
      `select count(*)::int as n from "${s}"."${t}" x where x::text like $1`,
      [`%${id}%`],
    );
    if (row?.n) hits.push(`${s}.${t}`);
  }
  return hits;
}

/** Puts `me` into every table that can hold a user id, through RPCs where practical. */
async function seedEverything(me: string, other: string) {
  await db.grant(me, 'pro', 'pack_jul');
  await db.sql(
    `insert into entitlement_log (user_id, product_id, event_type, active, payload)
     values ($1, 'pro', 'INITIAL_PURCHASE', true, jsonb_build_object('app_user_id', $2::text))`,
    [me, me],
  );
  await db.rpc(me, 'update_profile', { nickname: 'Raderas', settings: { sound: false } });
  await db.rpc(me, 'save_category_set', {
    name: 'Min mix',
    categories: [
      { id: 'klassiker.stad', name: 'x', custom: false, dict: null },
      { id: 'klassiker.land', name: 'x', custom: false, dict: null },
      { id: null, name: 'Saker i köket', custom: true, dict: null },
    ],
  });
  await db.rpc(me, 'set_block', { userId: other, kind: 'mute' });
  await db.rpc(other, 'set_block', { userId: me, kind: 'block' });
  await db.rpc(me, 'report_player', { targetId: other, reason: 'chat', snapshot: 'hej' });
  await db.rpc(other, 'report_player', { targetId: me, reason: 'nickname' });
  await db.sql(`select admin.ban_user($1, now() - interval '1 second', 'test unban')`, [me]);

  // A room I host with a finished round, answers, reports and "Klar".
  const s = await db.rpc<{ room: { id: string; code: string } }>(me, 'create_room', {
    settings: {},
  });
  const roomId = s.room.id;
  await db.rpc(other, 'join_room', { code: s.room.code });
  const roundId = randomUUID();
  await db.sql(
    `insert into rounds (id, room_id, number, letter, categories, participants, state, stopped_by)
     values ($1, $2, 1, 'K', '[]', $3, 'DONE', $4)`,
    [roundId, roomId, [me, other], me],
  );
  await db.sql(
    `insert into round_submissions (round_id, user_id, idempotency_key) values ($1, $2, 'k')`,
    [roundId, me],
  );
  for (const u of [me, other]) {
    await db.sql(
      `insert into answers (round_id, user_id, category_index, text, display_text, normalized, points)
       values ($1, $2, 0, 'Kalmar', 'Kalmar', 'kalmar', 10)`,
      [roundId, u],
    );
  }
  await db.sql(
    `insert into answer_reports (round_id, category_index, answer_user_id, reporter_id)
     values ($1, 0, $2, $3), ($1, 0, $3, $2)`,
    [roundId, me, other],
  );
  await db.sql(`insert into review_done (round_id, category_index, user_id) values ($1, 0, $2)`, [
    roundId,
    me,
  ]);
  await db.sql(`update rooms set state = 'GAME_OVER', game_ended_at = now() where id = $1`, [
    roomId,
  ]);
  await db.sql(
    `insert into idempotency_keys (user_id, rpc, key, response) values ($1, 'submit_answers', 'k', '{}')`,
    [me],
  );
  await db.sql(
    `insert into co_players (user_id, co_player_id, last_played_at) values ($1, $2, now()), ($2, $1, now())`,
    [me, other],
  );
  // Daily challenge (fixture dictionary so one can be generated).
  await db.sql(
    `insert into dictionary_entries (lang, dict, normalized)
     select 'sv', dict, w from (select distinct dict from category_library
       where lang = 'sv' and dict is not null and pack_id is null and season_id is null) d,
       unnest(array['bxa', 'bxb', 'bxc']) w
     on conflict do nothing`,
  );
  const { date } = await db.rpc<{ date: string }>(me, 'get_daily', { start: true });
  await db.rpc(me, 'submit_daily', { date, answers: ['bxa'], idempotencyKey: randomUUID() });
  return { roomId };
}

describe('delete_my_data (BJ-251, FR-111)', () => {
  it('leaves no row mentioning the user in any table, and keeps other players intact', async () => {
    const me = await db.createUser();
    const other = await db.createUser({ nickname: 'Kvar' });
    const { roomId } = await seedEverything(me, other);
    const before = await tablesMentioning(me);
    // The seed really reaches the tables the story lists.
    expect(before).toEqual(
      expect.arrayContaining([
        'admin.actions',
        'auth.users',
        'public.blocks',
        'public.category_sets',
        'public.co_players',
        'public.daily_answers',
        'public.daily_streaks',
        'public.entitlement_log',
        'public.entitlements',
        'public.idempotency_keys',
        'public.moderation_reports',
        'public.player_stats',
        'public.profiles',
        'public.rate_limit_events',
        'public.room_players',
        'public.rooms',
        'public.rounds',
      ]),
    );

    expect(await db.rpc(me, 'delete_my_data', {})).toEqual({ ok: true });
    expect(await tablesMentioning(me)).toEqual([]);

    // The other player keeps their profile, stats and the room (now hosted by them).
    expect(await db.sql('select nickname from profiles where id = $1', [other])).toEqual([
      { nickname: 'Kvar' },
    ]);
    expect(await db.sql('select host_id from rooms where id = $1', [roomId])).toEqual([
      { host_id: other },
    ]);
    expect(
      await db.sql('select games_played from player_stats where user_id = $1', [other]),
    ).toEqual([{ games_played: 1 }]);
    expect(await db.sql('select participants from rounds where room_id = $1', [roomId])).toEqual([
      { participants: [other] },
    ]);
  });

  it('a room I host alone is deleted; a room where I play hands over the crown', async () => {
    const me = await db.createUser();
    const other = await db.createUser();
    const alone = await db.rpc<{ room: { id: string } }>(me, 'create_room', { settings: {} });
    const shared = await db.rpc<{ room: { id: string; code: string } }>(me, 'create_room', {
      settings: {},
    });
    await db.rpc(other, 'join_room', { code: shared.room.code });
    await db.clearBroadcasts();
    await db.rpc(me, 'delete_my_data', {});
    expect(await db.sql('select 1 from rooms where id = $1', [alone.room.id])).toEqual([]);
    expect(await db.sql('select host_id from rooms where id = $1', [shared.room.id])).toEqual([
      { host_id: other },
    ]);
    const types = (await db.broadcasts(`room:${shared.room.id}`)).map((b) => b.payload.type);
    expect(types).toContain('player_left');
  });

  it('rejects a payload and needs a signed-in user', async () => {
    const me = await db.createUser();
    expect(await failure(db, me, 'delete_my_data', { confirm: true })).toEqual({
      code: 'invalid_payload',
      detail: { unknownKey: 'confirm' },
    });
    await expect(db.asAnon((q) => q(`select public.delete_my_data('{}'::jsonb)`))).rejects.toThrow(
      /permission denied/,
    );
  });

  it('is safe to call for a user without a profile row', async () => {
    const id = randomUUID();
    await db.sql('insert into auth.users (id) values ($1)', [id]);
    expect(await db.rpc(id, 'delete_my_data', {})).toEqual({ ok: true });
    expect(await tablesMentioning(id)).toEqual([]);
  });
});
