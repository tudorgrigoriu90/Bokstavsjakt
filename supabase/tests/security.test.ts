// BJ-316 · Security review (NFR-SEC-1..9). Denied cases for every table, view, sequence and
// schema, the function privilege baseline, and structural checks of every security definer
// function. docs/SECURITY-REVIEW.md links these tests.
import { randomUUID } from 'node:crypto';
import { openTestDb } from './helpers/testdb';
import type { Query, TestDb } from './helpers/testdb';

let db: TestDb;
let tables: string[];
beforeAll(async () => {
  db = await openTestDb();
  tables = (
    await db.sql<{ t: string }>(
      `select tablename as t from pg_tables where schemaname = 'public' order by 1`,
    )
  ).map((r) => r.t);
  const cols = await db.sql<{ t: string; c: string }>(
    `select distinct on (c.relname) c.relname as t, a.attname as c from pg_class c
       join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
                          and a.attidentity = '' and a.attgenerated = ''
      where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
      order by c.relname, a.attnum`,
  );
  firstColumn = new Map(cols.map((r) => [r.t, r.c]));
});
afterAll(async () => {
  await db.close();
});

/** Public RPCs that only the service role may call (bj.service_rpcs). */
const SERVICE_ONLY = ['apply_entitlement_event', 'claim_push_outbox', 'drop_push_token'];

/** Tables a signed-in user may read, each through a row policy (see schema.test.ts). */
const READABLE = [
  'answers',
  'blocks',
  'category_sets',
  'entitlements',
  'profiles',
  'room_players',
  'rooms',
  'rounds',
];

/** Runs `sql` as `role` and returns the SQLSTATE it failed with (or 'ok'). */
async function attempt(run: (fn: (q: Query) => Promise<unknown>) => Promise<unknown>, sql: string) {
  try {
    await run((q) => q(sql));
    return 'ok';
  } catch (e) {
    return (e as { code?: string }).code ?? 'error';
  }
}

/** A plain (non-identity) column of every public table, so UPDATE statements parse and reach the privilege check. */
let firstColumn: Map<string, string>;

const WRITES = (t: string) => {
  const c = firstColumn.get(t) as string;
  return [
    `insert into public.${t} default values`,
    `update public.${t} set ${c} = ${c} where false`,
    `delete from public.${t} where false`,
    `truncate public.${t}`,
  ];
};

describe('direct table access is denied (NFR-SEC-1)', () => {
  it('anon can neither read nor write any table', async () => {
    const results: string[] = [];
    for (const t of tables) {
      for (const sql of [`select 1 from public.${t} limit 1`, ...WRITES(t)]) {
        const code = await attempt((fn) => db.asAnon(fn), sql);
        if (code !== '42501') results.push(`${sql} → ${code}`);
      }
    }
    expect(results).toEqual([]);
  });

  it('authenticated cannot write any table', async () => {
    const uid = await db.createUser();
    const results: string[] = [];
    for (const t of tables) {
      for (const sql of WRITES(t)) {
        const code = await attempt((fn) => db.asUser(uid, fn), sql);
        if (code !== '42501') results.push(`${sql} → ${code}`);
      }
    }
    expect(results).toEqual([]);
  });

  it('authenticated cannot read any table without a row policy', async () => {
    const uid = await db.createUser();
    const results: string[] = [];
    for (const t of tables.filter((x) => !READABLE.includes(x))) {
      const code = await attempt((fn) => db.asUser(uid, fn), `select 1 from public.${t} limit 1`);
      if (code !== '42501') results.push(`${t} → ${code}`);
    }
    expect(results).toEqual([]);
  });

  it('an outsider reads none of the rows of the policy tables, and no secret columns', async () => {
    const a = await db.createUser({ nickname: 'Alva' });
    const b = await db.createUser({ nickname: 'Bosse' });
    const outsider = await db.createUser({ nickname: 'Cilla' });
    const roomId = randomUUID();
    const roundId = randomUUID();
    await db.grant(a, 'pro');
    await db.admin(async (q) => {
      await q(
        `insert into rooms (id, code, host_id, settings, max_players, password_hash, state)
         values ($1, 'SECRVW', $2, '{}', 10, 'hash', 'VALIDATING')`,
        [roomId, a],
      );
      await q(
        `insert into room_players (room_id, user_id, nickname, avatar)
         values ($1, $2, 'Alva', 'a01'), ($1, $3, 'Bosse', 'a02')`,
        [roomId, a, b],
      );
      await q(
        `insert into rounds (id, room_id, number, letter, categories, state)
         values ($1, $2, 1, 'S', '[]', 'VALIDATING')`,
        [roundId, roomId],
      );
      await q(
        `insert into answers (round_id, user_id, category_index, text, display_text, normalized)
         values ($1, $2, 0, 'Sala', 'Sala', 'sala')`,
        [roundId, a],
      );
      await q(`insert into blocks (user_id, blocked_user_id, kind) values ($1, $2, 'block')`, [
        a,
        b,
      ]);
      await q(
        `insert into category_sets (owner_id, name, categories) values ($1, 'Mitt set', '[]')`,
        [a],
      );
    });
    const visible = (uid: string) =>
      db.asUser(uid, async (q) => {
        const n = async (sql: string) => (await q(sql)).length;
        return {
          answers: await n('select round_id from answers'),
          blocks: await n('select user_id from blocks'),
          category_sets: await n('select id from category_sets'),
          entitlements: await n('select user_id from entitlements'),
          profiles: await n(`select id from profiles where id <> auth.uid()`),
          room_players: await n('select user_id from room_players'),
          rooms: await n('select id from rooms'),
          rounds: await n('select id from rounds'),
        };
      });
    expect(Object.keys(await visible(outsider)).sort()).toEqual(READABLE);
    expect(await visible(outsider)).toEqual({
      answers: 0,
      blocks: 0,
      category_sets: 0,
      entitlements: 0,
      profiles: 0,
      room_players: 0,
      rooms: 0,
      rounds: 0,
    });
    // The owner sees their rows, so the zeros above come from the policies and not from empty tables.
    expect(await visible(a)).toMatchObject({ blocks: 1, category_sets: 1, entitlements: 1 });
    // Column grants: the password hash and the unmasked answer text stay hidden even for members.
    for (const sql of ['select password_hash from rooms', 'select text from answers']) {
      expect(await attempt((fn) => db.asUser(a, fn), sql)).toBe('42501');
    }
  });

  it('views and sequences in public are closed to the API roles', async () => {
    const rows = await db.sql<{ name: string; role: string }>(
      `select c.relname as name, r.rolname as role
         from pg_class c cross join (values ('anon'), ('authenticated')) r(rolname)
        where c.relnamespace = 'public'::regnamespace
          and ((c.relkind in ('v', 'm') and has_table_privilege(r.rolname, c.oid, 'SELECT'))
            or (c.relkind = 'S' and (has_sequence_privilege(r.rolname, c.oid, 'USAGE')
                                     or has_sequence_privilege(r.rolname, c.oid, 'UPDATE'))))`,
    );
    expect(rows).toEqual([]);
    for (const v of ['health_summary', 'usage_vs_limits']) {
      expect(await attempt((fn) => db.asAnon(fn), `select * from public.${v}`)).toBe('42501');
    }
  });

  it('the admin, cron and extensions schemas are not usable by the API roles', async () => {
    const rows = await db.sql<{ s: string; r: string }>(
      `select n.nspname as s, r.rolname as r from pg_namespace n
        cross join (values ('anon'), ('authenticated')) r(rolname)
        where n.nspname in ('admin', 'cron', 'extensions', 'supabase_migrations')
          and has_schema_privilege(r.rolname, n.oid, 'USAGE')`,
    );
    expect(rows).toEqual([]);
    const bjForAnon = await db.sql<{ ok: boolean }>(
      `select has_schema_privilege('anon', 'bj', 'USAGE') as ok`,
    );
    expect(bjForAnon).toEqual([{ ok: false }]);
  });
});

describe('function privileges (NFR-SEC-1, Supabase security advisor)', () => {
  const executable = (role: string) =>
    db.sql<{ name: string }>(
      `select n.nspname || '.' || p.proname as name from pg_proc p
         join pg_namespace n on n.oid = p.pronamespace
        where n.nspname in ('public', 'bj', 'admin')
          and has_function_privilege($1, p.oid, 'EXECUTE') order by 1`,
      [role],
    );

  it('anon can execute no function of ours', async () => {
    expect(await executable('anon')).toEqual([]);
  });

  it('authenticated executes every public RPC except the service-only ones', async () => {
    const rpcs = await db.sql<{ name: string }>(
      `select proname as name from pg_proc where pronamespace = 'public'::regnamespace order by 1`,
    );
    const allowed = (await executable('authenticated'))
      .map((r) => r.name)
      .filter((n) => n.startsWith('public.'));
    expect(allowed).toEqual(
      rpcs.filter((r) => !SERVICE_ONLY.includes(r.name)).map((r) => `public.${r.name}`),
    );
  });

  it('apply_entitlement_event is executable by service_role only, also after a new lockdown', async () => {
    const check = () =>
      db.sql<{ role: string; ok: boolean }>(
        `select r.rolname as role,
                has_function_privilege(r.rolname, 'public.apply_entitlement_event(jsonb)', 'EXECUTE') as ok
           from (values ('anon'), ('authenticated'), ('service_role')) r(rolname) order by 1`,
      );
    const expected = [
      { role: 'anon', ok: false },
      { role: 'authenticated', ok: false },
      { role: 'service_role', ok: true },
    ];
    expect(await check()).toEqual(expected);
    // Every migration ends with bj.lockdown(), which grants public functions to authenticated.
    await db.sql('call bj.lockdown()');
    expect(await check()).toEqual(expected);
    const uid = await db.createUser();
    expect(
      await attempt(
        (fn) => db.asUser(uid, fn),
        `select public.apply_entitlement_event('{"eventId": "x", "type": "TEST", "eventAt": "2026-12-06T00:00:00Z"}')`,
      ),
    ).toBe('42501');
  });

  it('a service-only RPC created later stays closed after the next lockdown', async () => {
    await db.admin(async (q) => {
      await q(`create function public.svc_probe(p jsonb) returns jsonb language sql
               security definer set search_path = '' as $$ select p $$`);
      await q(`insert into bj.service_rpcs (signature) values ('public.svc_probe(jsonb)')`);
      await q('call bj.lockdown()');
    });
    const [row] = await db.sql<{ auth: boolean; svc: boolean }>(
      `select has_function_privilege('authenticated', 'public.svc_probe(jsonb)', 'EXECUTE') as auth,
              has_function_privilege('service_role', 'public.svc_probe(jsonb)', 'EXECUTE') as svc`,
    );
    expect(row).toEqual({ auth: false, svc: true });
    // A listed function that no longer exists does not break the lockdown.
    await db.admin(async (q) => {
      await q('drop function public.svc_probe(jsonb)');
      await q('call bj.lockdown()');
    });
    const left = await db.sql(`select 1 from bj.service_rpcs where signature like '%svc_probe%'`);
    expect(left).toHaveLength(1);
    await db.sql(`delete from bj.service_rpcs where signature = 'public.svc_probe(jsonb)'`);
  });

  it('the service-only registry is not readable by the API roles', async () => {
    const uid = await db.createUser();
    expect(await attempt((fn) => db.asUser(uid, fn), 'select * from bj.service_rpcs')).toBe(
      '42501',
    );
  });
});

describe('security definer functions (review)', () => {
  it('every function in public, bj and admin pins search_path to empty', async () => {
    const rows = await db.sql<{ name: string }>(
      `select n.nspname || '.' || p.proname as name from pg_proc p
         join pg_namespace n on n.oid = p.pronamespace
        where n.nspname in ('public', 'bj', 'admin')
          and not coalesce(p.proconfig @> array['search_path=""'], false)`,
    );
    // BJ-409: a procedure that commits may not have a SET clause; this one names every object
    // with its schema (checked below).
    expect(rows).toEqual([{ name: 'bj.sweep_rooms_job' }]);
    const [job] = await db.sql<{ src: string }>(
      `select prosrc as src from pg_proc where oid = 'bj.sweep_rooms_job'::regproc`,
    );
    expect(job?.src).not.toMatch(/(?<![.\w])(rooms|sweep_room)\b/u);
  });

  it('every client RPC requires a signed-in user and checks its payload keys (NFR-SEC-9)', async () => {
    const rows = await db.sql<{ name: string; uid: boolean; payload: boolean }>(
      `select proname as name, prosrc ~ 'bj\\.require_uid\\(\\)' as uid,
              prosrc ~ 'bj\\.check_payload\\(' as payload
         from pg_proc where pronamespace = 'public'::regnamespace order by 1`,
    );
    const bad = rows.filter((r) => !SERVICE_ONLY.includes(r.name) && !(r.uid && r.payload));
    expect(bad).toEqual([]);
  });

  it('the service-only RPC refuses other roles and checks its payload in bj', async () => {
    const [row] = await db.sql<{ guard: boolean; payload: boolean }>(
      `select (select prosrc from pg_proc where oid = 'public.apply_entitlement_event(jsonb)'::regprocedure)
                ~ 'service_role' as guard,
              (select prosrc from pg_proc where oid = 'bj.apply_entitlement_event(jsonb)'::regprocedure)
                ~ 'bj\\.check_payload\\(' as payload`,
    );
    expect(row).toEqual({ guard: true, payload: true });
  });

  it('dynamic SQL appears only in the reviewed functions, built with format(%I)', async () => {
    const rows = await db.sql<{ name: string; src: string }>(
      `select n.nspname || '.' || p.proname as name, p.prosrc as src from pg_proc p
         join pg_namespace n on n.oid = p.pronamespace
        where n.nspname in ('public', 'bj', 'admin') and p.prosrc ~* '\\mexecute\\M'
        order by 1`,
    );
    expect(rows.map((r) => r.name)).toEqual(['bj.bump_usage', 'bj.lockdown']);
    for (const r of rows) expect(r.src).toMatch(/format\(/);
  });
});

describe('rate limits (NFR-SEC-4, NFR-SEC-5)', () => {
  it('app_config.limits holds the documented values', async () => {
    const [row] = await db.sql<{ v: Record<string, number> }>(
      `select value as v from app_config where key = 'limits'`,
    );
    expect(row?.v).toMatchObject({
      roomCreatePerHour: 10,
      joinPerHour: 30,
      passwordFailures: 5,
      passwordFailureWindowSeconds: 600,
      chatIntervalSeconds: 2,
      reportsPerDay: 20,
      roomStatusPerHour: 20,
    });
  });
});
