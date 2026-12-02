import { randomBytes, randomUUID } from 'node:crypto';
import { RPC, parseRealtimeEvent } from '@bokstavsjakt/protocol';
import { Pool } from 'pg';
import type { PoolClient, QueryResultRow } from 'pg';
import { pgConfig } from './config';
import { createDatabase, dropDatabase } from './databases';

export type Role = 'postgres' | 'authenticated' | 'anon' | 'service_role';

/** Runs one SQL statement inside the current role/claims transaction. */
export type Query = <R extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[],
) => Promise<R[]>;

export interface NewProfile {
  nickname?: string;
  avatar?: string;
  ageConfirmed?: boolean;
}

/** A captured `realtime.send` call (see tests/shims/02_realtime.sql). */
export interface Broadcast {
  id: number;
  topic: string;
  event: string;
  private: boolean;
  payload: { type: string; roomId: string; stateVersion: number; payload: unknown };
}

/** An RPC failure as the client sees it: `error.message` is the API.md §5 code. */
export interface RpcError {
  code: string;
  detail: string | undefined;
  sqlState: string | undefined;
}

/**
 * The test clock. Unset, `bj.now()` is the real transaction time. Set, every query of this
 * TestDb runs with `bj.test_now` so deadlines, grace periods and rate limits can be crossed
 * deterministically.
 */
export class Clock {
  private current: Date | null = null;

  /** Freezes time at `at` (default: the real current time). */
  set(at: Date | string = new Date()): Date {
    this.current = new Date(at);
    return this.current;
  }

  /** Moves the frozen time forward (freezing it at the real time first if needed). */
  advance(seconds: number): Date {
    const base = this.current ?? new Date();
    this.current = new Date(base.getTime() + seconds * 1000);
    return this.current;
  }

  reset(): void {
    this.current = null;
  }

  now(): Date | null {
    return this.current;
  }
}

/**
 * RPCs whose response does not match packages/protocol yet; each entry is a known contract bug for
 * its owner to fix (then remove it here). ensure_profile lacks `createdAt` (BJ-130, DB-B track).
 */
const CONTRACT_PENDING = new Set(['ensure_profile']);

/** Errors meaning the server closed our connection (SQLSTATE class 57P / 08, or a dead socket). */
export function isConnectionLoss(error: unknown): boolean {
  const e = error as { code?: unknown; message?: unknown };
  return (
    (typeof e.code === 'string' && /^(57P0[123]|08\d{3})$/.test(e.code)) ||
    (typeof e.message === 'string' && /Connection terminated/i.test(e.message))
  );
}

/** Template database built by tests/global-setup.ts for this run. */
function templateName(env: NodeJS.ProcessEnv): string {
  const name = env.BJ_TEMPLATE_DB;
  if (!name)
    throw new Error('BJ_TEMPLATE_DB is not set: run the suite through jest (global setup)');
  return name;
}

export class TestDb {
  readonly clock = new Clock();
  private readonly pool: Pool;

  constructor(readonly name: string) {
    this.pool = new Pool({ ...pgConfig(name), max: 12 });
    // An idle pooled connection that the server terminates must not crash the test process.
    this.pool.on('error', () => undefined);
  }

  private async run<T>(
    role: Role,
    claims: Record<string, unknown> | null,
    fn: (q: Query) => Promise<T>,
  ): Promise<T> {
    for (let attempt = 1; ; attempt++) {
      try {
        return await this.runOnce(role, claims, fn);
      } catch (error) {
        // Another process on a shared server may terminate our backend (e.g. a restart or an
        // admin command): the transaction was rolled back, so running it again is safe.
        if (!isConnectionLoss(error) || attempt >= 3) throw error;
      }
    }
  }

  private async runOnce<T>(
    role: Role,
    claims: Record<string, unknown> | null,
    fn: (q: Query) => Promise<T>,
  ): Promise<T> {
    const client: PoolClient = await this.pool.connect();
    let broken: Error | undefined;
    try {
      await client.query('begin');
      const now = this.clock.now();
      await client.query(
        "select set_config('request.jwt.claims', $1, true), set_config('bj.test_now', $2, true)",
        [claims ? JSON.stringify(claims) : '', now ? now.toISOString() : ''],
      );
      if (role !== 'postgres') await client.query(`set local role ${role}`);
      const q: Query = async (text, params) => (await client.query(text, params)).rows;
      const result = await fn(q);
      await client.query('commit');
      return result;
    } catch (error) {
      if (isConnectionLoss(error)) {
        broken = error as Error;
      } else {
        await client.query('rollback');
      }
      throw error;
    } finally {
      // A broken connection is destroyed instead of going back to the pool.
      client.release(broken);
    }
  }

  /** Runs `fn` as the superuser (bypasses RLS; for arranging and inspecting state). */
  admin<T>(fn: (q: Query) => Promise<T>): Promise<T> {
    return this.run('postgres', null, fn);
  }

  /** One superuser statement. */
  sql<R extends QueryResultRow = QueryResultRow>(text: string, params?: unknown[]): Promise<R[]> {
    return this.admin((q) => q<R>(text, params));
  }

  /** Runs `fn` as Supabase's `authenticated` role with the JWT of user `uid`. */
  asUser<T>(uid: string, fn: (q: Query) => Promise<T>): Promise<T> {
    return this.run('authenticated', { sub: uid, role: 'authenticated', is_anonymous: true }, fn);
  }

  asAnon<T>(fn: (q: Query) => Promise<T>): Promise<T> {
    return this.run('anon', { role: 'anon' }, fn);
  }

  asService<T>(fn: (q: Query) => Promise<T>): Promise<T> {
    return this.run('service_role', { role: 'service_role' }, fn);
  }

  /** Calls `public.<name>(p jsonb)` the way `supabase.rpc(name, { p })` does, as `uid`. */
  async rpc<T = Record<string, unknown>>(uid: string, name: string, p: unknown = {}): Promise<T> {
    if (!/^[a-z_][a-z0-9_]*$/.test(name)) throw new Error(`bad rpc name: ${name}`);
    const { r, status } = await this.asUser(uid, async (q) => {
      const [call] = await q<{ r: T }>(`select public.${name}($1::jsonb) as r`, [
        JSON.stringify(p),
      ]);
      const [st] = await q<{ s: string | null }>(
        `select current_setting('response.status', true) as s`,
      );
      return { r: (call as { r: T }).r, status: (st as { s: string | null }).s };
    });
    // Like PostgREST: a function that sets response.status >= 400 commits and the client gets an
    // error whose body is the returned JSON (see bj.committed_error).
    if (status && Number(status) >= 400) {
      const body = r as { message: string; details: string | null; code: string };
      throw Object.assign(new Error(body.message), {
        detail: body.details ?? undefined,
        code: body.code,
      });
    }
    // Contract check (docs/API.md): every successful response of a documented RPC must parse with
    // the strict protocol schema the app uses.
    if (Object.hasOwn(RPC, name) && !CONTRACT_PENDING.has(name)) {
      RPC[name as keyof typeof RPC].response.parse(r);
    }
    return r;
  }

  /** Calls an RPC that must fail and returns its error code (rejects if it succeeds). */
  async rpcError(uid: string, name: string, p: unknown): Promise<RpcError> {
    let result: unknown;
    try {
      result = await this.rpc(uid, name, p);
    } catch (error) {
      const e = error as { message: string; detail?: string; code?: string };
      return { code: e.message, detail: e.detail || undefined, sqlState: e.code };
    }
    throw new Error(`expected ${name} to fail, but it returned ${JSON.stringify(result)}`);
  }

  /**
   * Creates an anonymous auth user plus its profile row and returns the user id. The nickname
   * defaults to a unique "P<6 hex>".
   */
  async createUser(profile: NewProfile = {}): Promise<string> {
    const id = randomUUID();
    await this.admin(async (q) => {
      await q('insert into auth.users (id) values ($1)', [id]);
      await q(
        'insert into public.profiles (id, nickname, avatar, age_confirmed) values ($1, $2, $3, $4)',
        [
          id,
          profile.nickname ?? `P${id.slice(0, 6)}`,
          profile.avatar ?? 'av01',
          profile.ageConfirmed ?? true,
        ],
      );
    });
    return id;
  }

  /** Grants the Pro entitlement (and optionally packs) the way the purchase webhook will. */
  async grant(uid: string, ...productIds: string[]): Promise<void> {
    for (const productId of productIds.length ? productIds : ['pro']) {
      await this.sql(
        `insert into public.entitlements (user_id, product_id, active, source)
         values ($1, $2, true, 'test')
         on conflict (user_id, product_id) do update set active = true`,
        [uid, productId],
      );
    }
  }

  /** Captured broadcasts in send order, optionally only those of one topic. */
  async broadcasts(topic?: string): Promise<Broadcast[]> {
    const rows = await this.sql<Broadcast>(
      `select id::int, topic, event, private, payload from realtime.messages
        where $1::text is null or topic = $1 order by id`,
      [topic ?? null],
    );
    // Contract check: every broadcast is a valid protocol event ({ type, roomId, stateVersion, payload }).
    for (const row of rows) parseRealtimeEvent(row.payload);
    return rows;
  }

  async clearBroadcasts(): Promise<void> {
    await this.sql('delete from realtime.messages');
  }

  /** Closes the pool and drops the database. */
  async close(): Promise<void> {
    await this.pool.end();
    await dropDatabase(this.name);
  }
}

/** Creates a fresh, uniquely named database copied from this run's migrated template. */
export async function openTestDb(env: NodeJS.ProcessEnv = process.env): Promise<TestDb> {
  const template = templateName(env);
  const name = `${template.replace(/^bj_tpl_/, 'bj_t_')}_${randomBytes(4).toString('hex')}`;
  await createDatabase(name, template);
  return new TestDb(name);
}
