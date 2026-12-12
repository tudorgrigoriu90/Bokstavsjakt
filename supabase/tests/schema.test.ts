import { randomUUID } from 'node:crypto';
import { openTestDb } from './helpers/testdb';
import type { TestDb } from './helpers/testdb';

let db: TestDb;
beforeAll(async () => {
  db = await openTestDb();
});
afterAll(async () => {
  await db.close();
});

const TABLES = [
  'answer_frequency',
  'answer_reports',
  'answers',
  'app_config',
  'blocks',
  'category_library',
  'category_sets',
  'club_drops',
  'co_players',
  'daily_answers',
  'daily_challenges',
  'daily_starts',
  'daily_stats',
  'daily_streak_shields',
  'daily_streaks',
  'dictionary_entries',
  'entitlement_events',
  'entitlement_log',
  'entitlements',
  'friendships',
  'head_to_head',
  'idempotency_keys',
  'language_folds',
  'languages',
  'league_history',
  'league_members',
  'league_seasons',
  'moderation_reports',
  'packs',
  'player_category_stats',
  'player_rare_answers',
  'player_stats',
  'private_league_members',
  'private_leagues',
  'profanity_allow',
  'profanity_terms',
  'profiles',
  'push_outbox',
  'push_tokens',
  'rate_limit_events',
  'request_counts',
  'review_done',
  'review_group_cache',
  'room_invites',
  'room_players',
  'rooms',
  'round_submissions',
  'rounds',
  'seasonal_sets',
  'stats_games',
  'ui_languages',
  'usage_active_users',
  'usage_daily',
];

/** Runs internal (bj) SQL as the superuser with the JWT claims of `uid`. */
async function asClaims<T>(uid: string | null, sql: string, params: unknown[] = []): Promise<T> {
  const rows = await db.admin(async (q) => {
    await q(`select set_config('request.jwt.claims', $1, true)`, [
      uid ? JSON.stringify({ sub: uid, role: 'authenticated' }) : '',
    ]);
    return q(sql, params);
  });
  return rows[0] as T;
}

async function errorOf(
  sql: string,
  params: unknown[] = [],
): Promise<{ code: string; detail?: string }> {
  try {
    await db.sql(sql, params);
  } catch (e) {
    const err = e as { message: string; detail?: string };
    return { code: err.message, detail: err.detail };
  }
  throw new Error(`expected failure: ${sql}`);
}

describe('tables and RLS (NFR-SEC-1)', () => {
  it('creates every §12.2 table plus the API bookkeeping tables', async () => {
    const rows = await db.sql<{ t: string }>(
      `select tablename as t from pg_tables where schemaname = 'public' order by 1`,
    );
    expect(rows.map((r) => r.t)).toEqual(TABLES);
  });

  it('enables RLS on every public table', async () => {
    const rows = await db.sql<{ t: string }>(
      `select c.relname as t from pg_class c
        where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and not c.relrowsecurity`,
    );
    expect(rows).toEqual([]);
  });

  it('gives anon and authenticated no write privilege on any table, anon not even select', async () => {
    const rows = await db.sql<{ t: string; r: string; p: string }>(
      `select c.relname as t, r.rolname as r, p.p
         from pg_class c
         cross join (values ('anon'), ('authenticated')) r(rolname)
         cross join (values ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE'), ('REFERENCES'),
                            ('TRIGGER'), ('SELECT')) p(p)
        where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'v', 'm')
          and has_table_privilege(r.rolname, c.oid, p.p)
          and not (r.rolname = 'authenticated' and p.p = 'SELECT')`,
    );
    expect(rows).toEqual([]);
    const cols = await db.sql(
      `select table_name, column_name from information_schema.column_privileges
        where grantee in ('anon', 'authenticated') and privilege_type <> 'SELECT'`,
    );
    expect(cols).toEqual([]);
  });

  it('only exposes the read policies a client needs', async () => {
    const rows = await db.sql<{ t: string; cmd: string }>(
      `select tablename as t, cmd from pg_policies where schemaname = 'public' order by 1`,
    );
    expect(rows).toEqual([
      { t: 'answers', cmd: 'SELECT' },
      { t: 'blocks', cmd: 'SELECT' },
      { t: 'category_sets', cmd: 'SELECT' },
      { t: 'entitlements', cmd: 'SELECT' },
      { t: 'profiles', cmd: 'SELECT' },
      { t: 'room_players', cmd: 'SELECT' },
      { t: 'rooms', cmd: 'SELECT' },
      { t: 'rounds', cmd: 'SELECT' },
    ]);
  });

  it('every public function is a security definer RPC with an empty search_path, not for anon', async () => {
    // Service-only RPCs (bj.service_rpcs, BJ-316) are checked in security.test.ts.
    const rows = await db.sql<{ name: string; ok: boolean }>(
      `select p.proname as name,
              p.prosecdef
              and p.proconfig @> array['search_path=""']
              and pg_get_function_identity_arguments(p.oid) = 'p jsonb'
              and p.prorettype = 'jsonb'::regtype
              and not has_function_privilege('anon', p.oid, 'EXECUTE')
              and (has_function_privilege('authenticated', p.oid, 'EXECUTE')
                   or p.oid in (select to_regprocedure(signature) from bj.service_rpcs)) as ok
         from pg_proc p where p.pronamespace = 'public'::regnamespace`,
    );
    expect(rows.filter((r) => !r.ok)).toEqual([]);
  });

  it('internal bj functions are not callable by the API roles except the RLS helpers', async () => {
    const rows = await db.sql<{ name: string; role: string }>(
      `select p.proname as name, r.rolname as role from pg_proc p
         cross join (values ('anon'), ('authenticated')) r(rolname)
        where p.pronamespace = 'bj'::regnamespace and has_function_privilege(r.rolname, p.oid, 'EXECUTE')
        order by 1, 2`,
    );
    expect(rows.filter((r) => r.role === 'anon')).toEqual([]);
    expect(rows.map((r) => r.name).sort()).toEqual(
      expect.arrayContaining(['is_room_member', 'round_answers_visible']),
    );
    expect(
      rows.every((r) =>
        ['can_access_topic', 'is_room_member', 'pre_request', 'round_answers_visible'].includes(
          r.name,
        ),
      ),
    ).toBe(true);
  });
});

describe('read policies', () => {
  let a: string; // host and member
  let b: string; // member
  let c: string; // outsider
  let roomId: string;
  let roundId: string;

  beforeAll(async () => {
    a = await db.createUser({ nickname: 'Alva' });
    b = await db.createUser({ nickname: 'Bosse' });
    c = await db.createUser({ nickname: 'Cilla' });
    roomId = randomUUID();
    roundId = randomUUID();
    await db.admin(async (q) => {
      await q(
        `insert into rooms (id, code, host_id, settings, max_players, password_hash, state)
         values ($1, 'ABCDEF', $2, '{}', 10, 'secret-hash', 'ANSWERING')`,
        [roomId, a],
      );
      await q(
        `insert into room_players (room_id, user_id, nickname, avatar)
         values ($1, $2, 'Alva', 'a01'), ($1, $3, 'Bosse', 'a02')`,
        [roomId, a, b],
      );
      await q(
        `insert into rounds (id, room_id, number, letter, categories, state)
         values ($1, $2, 1, 'S', '[]', 'ANSWERING')`,
        [roundId, roomId],
      );
      await q(
        `insert into answers (round_id, user_id, category_index, text, display_text, normalized)
         values ($1, $2, 0, 'Sala', 'Sala', 'sala'), ($1, $3, 0, 'Skövde', 'Skövde', 'skövde')`,
        [roundId, a, b],
      );
    });
  });

  const count = (uid: string, sql: string) => db.asUser(uid, async (q) => (await q(sql)).length);

  it('a member reads the room (without its password hash), players and rounds', async () => {
    expect(await count(a, 'select id, code, state from rooms')).toBe(1);
    expect(await count(a, 'select * from room_players')).toBe(2);
    expect(await count(a, 'select * from rounds')).toBe(1);
    await expect(db.asUser(a, (q) => q('select password_hash from rooms'))).rejects.toThrow(
      /permission denied/,
    );
  });

  it('a non-member reads nothing of the room', async () => {
    expect(await count(c, 'select id from rooms')).toBe(0);
    expect(await count(c, 'select * from room_players')).toBe(0);
    expect(await count(c, 'select * from rounds')).toBe(0);
    expect(await count(c, 'select round_id from answers')).toBe(0);
  });

  it("a user reads only their own profile; co-members' nickname/avatar via room_players", async () => {
    const own = await db.asUser(a, (q) => q('select id, nickname from profiles'));
    expect(own).toEqual([{ id: a, nickname: 'Alva' }]);
    const names = await db.asUser(a, (q) =>
      q('select nickname, avatar from room_players order by nickname'),
    );
    expect(names).toEqual([
      { nickname: 'Alva', avatar: 'a01' },
      { nickname: 'Bosse', avatar: 'a02' },
    ]);
  });

  it("others' answers are hidden until VALIDATING (NFR-SEC-3), the raw text always", async () => {
    const visible = (uid: string) =>
      db.asUser(uid, (q) =>
        q<{ user_id: string }>('select user_id, display_text from answers order by user_id'),
      );
    for (const state of ['LETTER_REVEAL', 'ANSWERING', 'COLLECTING']) {
      await db.sql('update rounds set state = $2 where id = $1', [roundId, state]);
      expect((await visible(a)).map((r) => r.user_id)).toEqual([a]);
    }
    for (const state of ['VALIDATING', 'DONE']) {
      await db.sql('update rounds set state = $2 where id = $1', [roundId, state]);
      expect((await visible(a)).length).toBe(2);
      expect((await visible(c)).length).toBe(0);
    }
    await expect(db.asUser(a, (q) => q('select text from answers'))).rejects.toThrow(
      /permission denied/,
    );
    await expect(db.asUser(a, (q) => q('select normalized from answers'))).rejects.toThrow(
      /permission denied/,
    );
  });

  it('a member who left loses access', async () => {
    await db.sql('update room_players set left_at = now() where user_id = $1', [b]);
    expect(await count(b, 'select id from rooms')).toBe(0);
    await db.sql('update room_players set left_at = null where user_id = $1', [b]);
  });

  it('entitlements, blocks and category sets: own rows only', async () => {
    await db.grant(a);
    await db.grant(b, 'pro');
    await db.sql(
      `insert into blocks (user_id, blocked_user_id, kind) values ($1, $2, 'block'), ($2, $1, 'mute')`,
      [a, b],
    );
    await db.sql(
      `insert into category_sets (owner_id, name, categories) values ($1, 'Mina', '[]'), ($2, 'Hans', '[]')`,
      [a, b],
    );
    for (const t of ['entitlements', 'blocks']) {
      expect(await db.asUser(a, (q) => q(`select user_id from ${t}`))).toEqual([{ user_id: a }]);
    }
    expect(await db.asUser(a, (q) => q('select name from category_sets'))).toEqual([
      { name: 'Mina' },
    ]);
  });

  it('denies every direct write and every read for anon', async () => {
    await expect(
      db.asUser(a, (q) => q(`update rooms set state = 'CLOSED' where id = $1`, [roomId])),
    ).rejects.toThrow(/permission denied/);
    await expect(
      db.asUser(a, (q) => q(`insert into profiles (id) values ($1)`, [randomUUID()])),
    ).rejects.toThrow(/permission denied/);
    await expect(db.asUser(a, (q) => q('delete from answers'))).rejects.toThrow(
      /permission denied/,
    );
    await expect(db.asAnon((q) => q('select id from rooms'))).rejects.toThrow(/permission denied/);
    await expect(db.asUser(a, (q) => q('select * from app_config'))).rejects.toThrow(
      /permission denied/,
    );
  });
});

describe('internal helpers', () => {
  it('bj.raise carries the code and JSON detail', async () => {
    expect(await errorOf(`select bj.raise('room_full', '{"maxPlayers": 10}')`)).toEqual({
      code: 'room_full',
      detail: '{"maxPlayers": 10}',
    });
    expect(await errorOf(`select bj.raise('wrong_state')`)).toMatchObject({ code: 'wrong_state' });
  });

  it('bj.require_uid needs a JWT', async () => {
    const uid = await db.createUser();
    expect(await asClaims(uid, 'select bj.require_uid() as u')).toEqual({ u: uid });
    await expect(asClaims(null, 'select bj.require_uid()')).rejects.toThrow('not_authenticated');
  });

  it('bj.check_payload rejects non-objects, unknown and missing keys', async () => {
    const check = (p: unknown) =>
      errorOf(`select bj.check_payload($1::jsonb, array['a','b'], array['a'])`, [
        JSON.stringify(p),
      ]);
    expect(
      await db.sql(`select bj.check_payload('{"a":1}', array['a','b'], array['a']) as r`),
    ).toEqual([{ r: '' }]);
    expect(await check([1])).toMatchObject({ code: 'invalid_payload' });
    expect(await check({ a: 1, c: 2 })).toEqual({
      code: 'invalid_payload',
      detail: '{"unknownKey": "c"}',
    });
    expect(await check({ b: 1 })).toEqual({
      code: 'invalid_payload',
      detail: '{"missingKey": "a"}',
    });
    expect(await check({ a: null })).toMatchObject({ detail: '{"missingKey": "a"}' });
    expect(await errorOf(`select bj.check_payload(null, array['a'])`)).toMatchObject({
      code: 'invalid_payload',
    });
  });

  it('typed getters return null for absent/null and reject wrong types', async () => {
    const get = async (fn: string, p: unknown) =>
      (await db.sql<{ v: unknown }>(`select bj.${fn}($1::jsonb, 'k') as v`, [JSON.stringify(p)]))[0]
        ?.v;
    const bad = (fn: string, p: unknown) =>
      errorOf(`select bj.${fn}($1::jsonb, 'k')`, [JSON.stringify(p)]);
    const id = randomUUID();
    expect(await get('p_text', { k: 'x' })).toBe('x');
    expect(await get('p_uuid', { k: id })).toBe(id);
    expect(await get('p_int', { k: 7 })).toBe(7);
    expect(await get('p_bool', { k: false })).toBe(false);
    expect(await get('p_text_array', { k: ['a', 'b'] })).toEqual(['a', 'b']);
    for (const fn of ['p_text', 'p_uuid', 'p_int', 'p_bool', 'p_text_array']) {
      expect(await get(fn, {})).toBeNull();
      expect(await get(fn, { k: null })).toBeNull();
    }
    expect(await bad('p_text', { k: 1 })).toEqual({
      code: 'invalid_payload',
      detail: '{"badType": "k"}',
    });
    expect(await bad('p_uuid', { k: 'nope' })).toMatchObject({ code: 'invalid_payload' });
    expect(await bad('p_int', { k: '1' })).toMatchObject({ code: 'invalid_payload' });
    expect(await bad('p_int', { k: 1.5 })).toMatchObject({ code: 'invalid_payload' });
    expect(await bad('p_int', { k: 1e12 })).toMatchObject({ code: 'invalid_payload' });
    expect(await bad('p_bool', { k: 'true' })).toMatchObject({ code: 'invalid_payload' });
    expect(await bad('p_text_array', { k: 'a' })).toMatchObject({ code: 'invalid_payload' });
    expect(await bad('p_text_array', { k: ['a', 1] })).toMatchObject({ code: 'invalid_payload' });
  });

  it('bj.config_int reads app_config with a default', async () => {
    const [r] = await db.sql(
      `select bj.config_int('limits', 'joinPerHour', 0) as a, bj.config_int('limits', 'nope', 3) as b,
              bj.config_int('nope', 'x', 4) as c`,
    );
    expect(r).toEqual({ a: 30, b: 3, c: 4 });
  });

  it('rate limits count events in a sliding window', async () => {
    const uid = await db.createUser();
    db.clock.set('2026-12-01T10:00:00Z');
    const check = () => db.sql(`select bj.rate_limit_check($1, 'x', 's', 2, '1 hour')`, [uid]);
    await check();
    await db.sql(`select bj.rate_limit_record($1, 'x', 's'), bj.rate_limit_record($1, 'x', 's')`, [
      uid,
    ]);
    await db.sql(`select bj.rate_limit_record($1, 'x', 'other'), bj.rate_limit_record($1, 'y')`, [
      uid,
    ]);
    expect(await errorOf(`select bj.rate_limit_check($1, 'x', 's', 2, '1 hour')`, [uid])).toEqual({
      code: 'rate_limited',
      detail: '{"action": "x"}',
    });
    db.clock.advance(3601);
    await check();
    db.clock.reset();
  });

  it('stores idempotent responses once', async () => {
    const uid = await db.createUser();
    const get = () => db.sql(`select bj.idempotent_get($1, 'rpc', 'k') as r`, [uid]);
    expect(await get()).toEqual([{ r: null }]);
    expect(await db.sql(`select bj.idempotent_put($1, 'rpc', 'k', '{"a":1}') as r`, [uid])).toEqual(
      [{ r: { a: 1 } }],
    );
    await db.sql(`select bj.idempotent_put($1, 'rpc', 'k', '{"a":2}')`, [uid]);
    expect(await get()).toEqual([{ r: { a: 1 } }]);
  });

  it('bj.ensure_profile_row creates a default profile once', async () => {
    const id = randomUUID();
    await db.sql('insert into auth.users (id) values ($1)', [id]);
    const [p] = await db.sql(`select (bj.ensure_profile_row($1)).nickname as n`, [id]);
    expect(p).toEqual({ n: 'Spelare' });
    await db.sql(`update profiles set nickname = 'Ny' where id = $1`, [id]);
    expect(await db.sql(`select (bj.ensure_profile_row($1)).nickname as n`, [id])).toEqual([
      { n: 'Ny' },
    ]);
  });

  it('bj.check_not_banned', async () => {
    const uid = await db.createUser();
    await db.sql(`select bj.check_not_banned($1)`, [uid]);
    await db.sql(`update profiles set banned_until = now() + interval '1 day' where id = $1`, [
      uid,
    ]);
    expect(await errorOf(`select bj.check_not_banned($1)`, [uid])).toMatchObject({
      code: 'banned',
    });
  });

  it('bj.has_pro and bj.owned_packs read active, unexpired entitlements', async () => {
    const uid = await db.createUser();
    await db.sql(
      `insert into packs (id, name) values ('melodifestivalen', 'Mello'), ('jul', 'Jul')
       on conflict (id) do nothing`,
    );
    const [all] = await db.sql<{ ids: string[] }>(
      `select array_agg(id order by id) as ids from packs
        where id not in (select pack_id from club_drops) or bj.club_drop_live(id, now())`,
    );
    const read = async () =>
      (await db.sql(`select bj.has_pro($1) as pro, bj.owned_packs($1) as packs`, [uid]))[0];
    expect(await read()).toEqual({ pro: false, packs: [] });
    await db.grant(uid, 'pro', 'pack_jul');
    expect(await read()).toEqual({ pro: true, packs: ['jul'] });
    await db.sql(
      `update entitlements set expires_at = now() - interval '1 s' where product_id = 'pro'`,
    );
    await db.grant(uid, 'all_packs');
    expect(await read()).toEqual({ pro: false, packs: all?.ids });
    await db.sql(`update entitlements set active = false where user_id = $1`, [uid]);
    expect(await read()).toEqual({ pro: false, packs: [] });
  });

  it('profanity helpers detect and mask listed terms case-insensitively (BJ-230 matcher)', async () => {
    await db.sql(`insert into profanity_terms (term) values ('fan')`);
    const [r] = await db.sql(
      `select bj.contains_profanity('Fy FAN!') as hit, bj.contains_profanity('Stockholm') as miss,
              bj.contains_profanity(null) as nul, bj.mask_profanity('Fy FAN och fan') as masked,
              bj.mask_profanity('Sala') as clean`,
    );
    expect(r).toEqual({
      hit: true,
      miss: false,
      nul: false,
      masked: 'Fy **** och ****',
      clean: 'Sala',
    });
    await db.sql(`delete from profanity_terms where term = 'fan'`);
  });
});
