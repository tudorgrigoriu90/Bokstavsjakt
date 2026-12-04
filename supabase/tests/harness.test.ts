import { randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from 'pg';
import { MIGRATIONS_DIR, SHIMS_DIR, assertSafeIdentifier, pgConfig } from './helpers/config';
import {
  buildTemplate,
  createDatabase,
  dropDatabase,
  dropDatabasesWithPrefix,
  withClient,
} from './helpers/databases';
import { applyMigrations, listMigrations } from './helpers/migrate';
import { readTestSources, untestedFunctions } from './helpers/rpc-coverage';
import { Clock, isConnectionLoss, openTestDb } from './helpers/testdb';
import type { TestDb } from './helpers/testdb';

let db: TestDb;
beforeAll(async () => {
  db = await openTestDb();
});
afterAll(async () => {
  await db.close();
});

const prefix = () => `${(process.env.BJ_TEMPLATE_DB as string).replace('bj_tpl_', 'bj_x_')}`;

describe('shims', () => {
  it('creates the Supabase API roles, service_role bypassing RLS', async () => {
    const rows = await db.sql<{ rolname: string; rolbypassrls: boolean }>(
      `select rolname, rolbypassrls from pg_roles
        where rolname in ('anon', 'authenticated', 'service_role') order by rolname`,
    );
    expect(rows).toEqual([
      { rolname: 'anon', rolbypassrls: false },
      { rolname: 'authenticated', rolbypassrls: false },
      { rolname: 'service_role', rolbypassrls: true },
    ]);
  });

  it('auth.uid() and auth.role() read the JWT claims like Supabase', async () => {
    const uid = await db.createUser();
    const [user] = await db.asUser(uid, (q) =>
      q<{ uid: string; role: string; cur: string }>(
        'select auth.uid() as uid, auth.role() as role, current_user as cur',
      ),
    );
    expect(user).toEqual({ uid, role: 'authenticated', cur: 'authenticated' });
    const [anon] = await db.asAnon((q) =>
      q('select auth.uid() as uid, auth.role() as role, current_user as cur'),
    );
    expect(anon).toEqual({ uid: null, role: 'anon', cur: 'anon' });
    const [svc] = await db.asService((q) => q('select auth.role() as role, current_user as cur'));
    expect(svc).toEqual({ role: 'service_role', cur: 'service_role' });
    // The legacy per-claim setting also works.
    const [legacy] = await db.admin((q) =>
      q(
        `select set_config('request.jwt.claim.sub', $1, true),
                set_config('request.jwt.claim.role', 'authenticated', true),
                auth.uid() as uid, auth.role() as role`,
        [uid],
      ),
    );
    expect(legacy).toMatchObject({ uid, role: 'authenticated' });
  });

  it('realtime.send captures broadcasts and realtime.topic() reads the channel topic', async () => {
    await db.clearBroadcasts();
    const rid = randomUUID();
    const event = (v: number) =>
      JSON.stringify({
        type: 'reaction',
        roomId: rid,
        stateVersion: v,
        payload: { userId: rid, emoji: '🎉' },
      });
    await db.sql(
      `select realtime.send($1, 'x', 'room:1', true), realtime.send($2, 'y', 'room:2', false)`,
      [event(1), event(2)],
    );
    const all = await db.broadcasts();
    expect(all.map((b) => [b.topic, b.event, b.private])).toEqual([
      ['room:1', 'x', true],
      ['room:2', 'y', false],
    ]);
    expect(all[0]?.payload.stateVersion).toBe(1);
    expect((await db.broadcasts('room:2')).map((b) => b.event)).toEqual(['y']);
    const [t] = await db.sql(
      `select set_config('realtime.topic', 'room:9', true), realtime.topic() as t`,
    );
    expect(t?.t).toBe('room:9');
    const uid = await db.createUser();
    await expect(
      db.asUser(uid, (q) => q(`select realtime.send('{}', 'x', 'room:1', true)`)),
    ).rejects.toThrow(/permission denied/);
    // broadcasts() enforces the protocol: a malformed event fails the test that produced it.
    await db.sql(`select realtime.send('{"type":"nope"}', 'nope', 'room:3', true)`);
    await expect(db.broadcasts('room:3')).rejects.toThrow();
    await db.clearBroadcasts();
    expect(await db.broadcasts()).toEqual([]);
  });

  it('cron.schedule records jobs by name (upsert) and cron.unschedule removes them', async () => {
    await db.sql(`select cron.schedule('j', '* * * * *', 'select 1')`);
    await db.sql(`select cron.schedule('j', '*/5 * * * *', 'select 2')`);
    expect(
      await db.sql(`select jobname, schedule, command from cron.job where jobname = 'j'`),
    ).toEqual([{ jobname: 'j', schedule: '*/5 * * * *', command: 'select 2' }]);
    expect(await db.sql(`select cron.unschedule('j') as ok`)).toEqual([{ ok: true }]);
    expect(await db.sql(`select cron.unschedule('j') as ok`)).toEqual([{ ok: false }]);
  });
});

describe('migrations', () => {
  it('a re-run on the same database is a no-op', async () => {
    const applied = await withClient(db.name, (c) => applyMigrations(c, MIGRATIONS_DIR));
    expect(applied).toEqual([]);
    const rows = await db.sql<{ n: number }>(
      'select count(*)::int as n from supabase_migrations.schema_migrations',
    );
    expect(rows[0]?.n).toBe(listMigrations(MIGRATIONS_DIR).length);
  });

  it('rejects badly named files and rolls back a failing migration', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'bj-mig-'));
    writeFileSync(join(dir, 'notes.txt'), 'ignored');
    writeFileSync(join(dir, '20260101000000_ok.sql'), 'create table bj_ok (id int);');
    writeFileSync(join(dir, '20260101000001_bad.sql'), 'create table bj_bad (id int); select 1/0;');
    await expect(withClient(db.name, (c) => applyMigrations(c, dir))).rejects.toThrow(
      /migration 20260101000001_bad failed: division by zero/,
    );
    expect(
      await db.sql(`select to_regclass('bj_ok')::text as ok, to_regclass('bj_bad') as bad`),
    ).toEqual([{ ok: 'bj_ok', bad: null }]);
    writeFileSync(join(dir, 'Bad-Name.sql'), '');
    expect(() => listMigrations(dir)).toThrow(/<YYYYMMDDHHMMSS>_<name>\.sql: Bad-Name\.sql/);
  });

  it('every migration is named by the Supabase CLI convention', () => {
    expect(listMigrations(MIGRATIONS_DIR).length).toBeGreaterThan(0);
  });
});

describe('databases', () => {
  it('isolates test files: each gets its own database', async () => {
    const other = await openTestDb();
    try {
      expect(other.name).not.toBe(db.name);
      await other.sql('create table only_here (id int)');
      expect(await db.sql(`select to_regclass('only_here') as t`)).toEqual([{ t: null }]);
    } finally {
      await other.close();
    }
  });

  it('requires the template from the global setup', async () => {
    await expect(openTestDb({})).rejects.toThrow(/BJ_TEMPLATE_DB is not set/);
  });

  it('retries a copy while the template is in use, and gives up eventually', async () => {
    const held = new Client(pgConfig(db.name));
    await held.connect();
    try {
      await expect(createDatabase(`${prefix()}_copy`, db.name, 2)).rejects.toMatchObject({
        code: '55006',
      });
    } finally {
      await held.end();
    }
    await expect(createDatabase(db.name)).rejects.toMatchObject({ code: '42P04' });
  });

  it('builds a template from given dirs and drops databases by prefix', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'bj-tpl-'));
    writeFileSync(join(dir, '20260101000000_one.sql'), 'create table one (id int);');
    const name = `${prefix()}_tpl`;
    await buildTemplate(name, { shims: SHIMS_DIR, migrations: dir });
    const tables = await withClient(name, (c) =>
      c.query(`select to_regclass('one')::text as one, to_regprocedure('auth.uid()')::text as uid`),
    );
    expect(tables.rows).toEqual([{ one: 'one', uid: 'auth.uid()' }]);
    await createDatabase(`${prefix()}_other`);
    expect(await dropDatabasesWithPrefix(prefix())).toEqual([`${prefix()}_other`, name]);
    expect(await dropDatabasesWithPrefix(prefix())).toEqual([]);
    await dropDatabase(name);
  });

  it('only accepts safe identifiers and reads libpq env vars', () => {
    expect(assertSafeIdentifier('bj_ok_1')).toBe('bj_ok_1');
    expect(() => assertSafeIdentifier('x; drop')).toThrow(/unsafe database name/);
    expect(pgConfig('d', {})).toEqual({
      host: 'localhost',
      port: 5432,
      user: 'postgres',
      password: 'postgres',
      database: 'd',
    });
    expect(pgConfig('d', { PGHOST: 'h', PGPORT: '6543', PGUSER: 'u', PGPASSWORD: 'p' })).toEqual({
      host: 'h',
      port: 6543,
      user: 'u',
      password: 'p',
      database: 'd',
    });
  });
});

describe('TestDb helpers', () => {
  it('the clock drives bj.now(): set, advance, reset', async () => {
    const at = db.clock.set('2026-12-01T10:00:00Z');
    expect(at.toISOString()).toBe('2026-12-01T10:00:00.000Z');
    const read = async () =>
      (await db.sql<{ t: Date }>('select bj.now() as t'))[0]?.t.toISOString();
    expect(await read()).toBe('2026-12-01T10:00:00.000Z');
    db.clock.advance(3.5);
    expect(await read()).toBe('2026-12-01T10:00:03.500Z');
    db.clock.reset();
    const real = new Date((await read()) as string).getTime();
    expect(Math.abs(real - Date.now())).toBeLessThan(60_000);
  });

  it('Clock.advance starts from the real time when unset, Clock.set defaults to now', () => {
    const clock = new Clock();
    expect(clock.now()).toBeNull();
    const before = Date.now();
    expect(clock.advance(10).getTime()).toBeGreaterThanOrEqual(before + 10_000);
    expect(Math.abs(clock.set().getTime() - Date.now())).toBeLessThan(1000);
  });

  it('retries a transaction whose connection the server terminated (shared servers)', async () => {
    let attempts = 0;
    const rows = await db.admin(async (q) => {
      attempts++;
      if (attempts === 1) await q('select pg_terminate_backend(pg_backend_pid())');
      return q('select 1 as one');
    });
    expect(rows).toEqual([{ one: 1 }]);
    expect(attempts).toBe(2);
    // It gives up after 3 attempts.
    await expect(
      db.admin((q) => q('select pg_terminate_backend(pg_backend_pid())')),
    ).rejects.toMatchObject({ code: '57P01' });
    expect(await db.sql('select 2 as two')).toEqual([{ two: 2 }]);
    // An idle pooled connection killed from outside is dropped without crashing the run.
    await Promise.all([db.sql('select pg_sleep(0.05)'), db.sql('select pg_sleep(0.05)')]);
    await withClient('postgres', (c) =>
      c.query('select pg_terminate_backend(pid) from pg_stat_activity where datname = $1', [
        db.name,
      ]),
    );
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(await db.sql('select 3 as three')).toEqual([{ three: 3 }]);
  });

  it('recognises connection-loss errors only', () => {
    expect(isConnectionLoss({ code: '57P01' })).toBe(true);
    expect(isConnectionLoss({ code: '08006' })).toBe(true);
    expect(isConnectionLoss(new Error('Connection terminated unexpectedly'))).toBe(true);
    expect(isConnectionLoss({ code: '23505', message: 'duplicate' })).toBe(false);
    expect(isConnectionLoss({ code: 7 })).toBe(false);
  });

  it('rolls back a failing transaction', async () => {
    await expect(
      db.admin(async (q) => {
        await q('create table rolled_back (id int)');
        await q('select 1/0');
      }),
    ).rejects.toThrow(/division by zero/);
    expect(await db.sql(`select to_regclass('rolled_back') as t`)).toEqual([{ t: null }]);
  });

  it('rpc / rpcError call public functions as the user and surface the error code', async () => {
    await db.sql(`
      create function public.harness_echo(p jsonb) returns jsonb language plpgsql as $$
      begin
        if p ? 'fail' then
          raise exception '%', p->>'fail' using errcode = 'P0001', detail = coalesce(p->>'detail', '');
        end if;
        return jsonb_build_object('uid', auth.uid(), 'p', p);
      end $$;
      grant execute on function public.harness_echo(jsonb) to authenticated;`);
    const uid = await db.createUser();
    expect(await db.rpc(uid, 'harness_echo', { a: 1 })).toEqual({ uid, p: { a: 1 } });
    expect(await db.rpc(uid, 'harness_echo')).toEqual({ uid, p: {} });
    expect(
      await db.rpcError(uid, 'harness_echo', { fail: 'room_full', detail: '{"m":2}' }),
    ).toEqual({ code: 'room_full', detail: '{"m":2}', sqlState: 'P0001' });
    expect(await db.rpcError(uid, 'harness_echo', { fail: 'x' })).toEqual({
      code: 'x',
      detail: undefined,
      sqlState: 'P0001',
    });
    await expect(db.rpcError(uid, 'harness_echo', {})).rejects.toThrow(
      /expected harness_echo to fail/,
    );
    await expect(db.rpc(uid, 'Bad Name')).rejects.toThrow(/bad rpc name/);
    await db.sql('drop function public.harness_echo(jsonb)');
  });
});

describe('rpc coverage check', () => {
  it('reads test sources recursively', () => {
    const dir = mkdtempSync(join(tmpdir(), 'bj-src-'));
    mkdirSync(join(dir, 'nested'));
    writeFileSync(join(dir, 'nested', 'x.test.ts'), "'x'");
    writeFileSync(join(dir, 'y.ts'), "'y'");
    expect([...readTestSources(dir).values()]).toEqual(["'x'"]);
  });

  it('flags public functions that no test calls', () => {
    const sources = new Map([['a.test.ts', "db.rpc(u, 'create_room', {})"]]);
    expect(untestedFunctions(['join_room', 'create_room', 'advance_room'], sources)).toEqual([
      'advance_room',
      'join_room',
    ]);
  });

  it('every public SQL function has a test that calls it (NFR-MAINT-2)', async () => {
    const rows = await db.sql<{ name: string }>(
      `select p.proname as name from pg_proc p
        where p.pronamespace = 'public'::regnamespace
          and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')`,
    );
    const sources = readTestSources(__dirname);
    expect(sources.size).toBeGreaterThan(0);
    expect(
      untestedFunctions(
        rows.map((r) => r.name),
        sources,
      ),
    ).toEqual([]);
  });
});
