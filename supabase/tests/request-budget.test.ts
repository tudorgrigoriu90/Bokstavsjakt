// BJ-345 · Per-user request budget (NFR-SEC-5, SECURITY-REVIEW S3). bj.pre_request() counts each
// API request per user: per RPC and in total per minute (sliding window), plus explicit longer
// limits for RPCs that write or are costly. Above a limit the request fails with rate_limited.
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

const T0 = Date.parse('2026-12-09T12:00:30Z');
const at = (s: number) => db.clock.set(new Date(T0 + s * 1000));

/** One API request as PostgREST runs it: the pre-request hook for `path`, as user `uid`. */
async function request(
  uid: string,
  path: string,
  readOnly = false,
  opts: { method?: string; fail?: boolean } = {},
): Promise<unknown> {
  try {
    await db.asUser(uid, async (q) => {
      if (readOnly) await q('set transaction read only');
      await q(
        `select set_config('request.headers', '{}', true), set_config('request.path', $1, true),
                set_config('request.method', $2, true)`,
        [path, opts.method ?? 'POST'],
      );
      await q('select bj.pre_request()');
      // The RPC itself fails: PostgREST rolls the whole request back.
      if (opts.fail) await q(`select 1 / 0`);
    });
    return null;
  } catch (error) {
    const e = error as { message: string; detail?: string };
    return { code: e.message, detail: e.detail ? (JSON.parse(e.detail) as unknown) : null };
  }
}

async function burst(uid: string, path: string, n: number): Promise<unknown[]> {
  const out: unknown[] = [];
  for (let i = 0; i < n; i++) out.push(await request(uid, path));
  return out;
}

const limited = (action: string) => ({ code: 'rate_limited', detail: { action } });

describe('request budget (BJ-345)', () => {
  it('a heartbeat every 10 s for an hour stays far below the budget', async () => {
    const me = await db.createUser();
    for (let s = 0; s < 3600; s += 10) {
      at(s);
      expect(await request(me, '/rpc/heartbeat')).toBeNull();
    }
  });

  it('caps one RPC per minute and recovers as the window slides', async () => {
    const me = await db.createUser();
    at(0);
    const results = await burst(me, '/rpc/get_my_stats', 61);
    expect(results.slice(0, 60).every((r) => r === null)).toBe(true);
    expect(results[60]).toEqual(limited('requests'));
    // Other RPCs have their own per-RPC budget.
    expect(await request(me, '/rpc/heartbeat')).toBeNull();
    // Two minutes later the old window no longer counts.
    at(120);
    expect(await request(me, '/rpc/get_my_stats')).toBeNull();
  });

  it('caps all requests of a user together', async () => {
    const me = await db.createUser();
    at(0);
    const rpcs = ['get_my_stats', 'list_blocks', 'get_daily', 'list_category_sets', 'get_review'];
    const results: unknown[] = [];
    for (const name of rpcs) results.push(...(await burst(me, `/rpc/${name}`, 50)));
    expect(results.slice(0, 240).every((r) => r === null)).toBe(true);
    expect(results[240]).toEqual(limited('requests'));
  });

  it('budgets are per user', async () => {
    const a = await db.createUser();
    const b = await db.createUser();
    at(0);
    await burst(a, '/rpc/get_my_stats', 60);
    expect(await request(a, '/rpc/get_my_stats')).toEqual(limited('requests'));
    expect(await request(b, '/rpc/get_my_stats')).toBeNull();
  });

  it.each([
    ['update_profile', 120, 3600],
    ['set_block', 60, 3600],
    ['save_category_set', 60, 3600],
    ['delete_category_set', 60, 3600],
    ['export_my_data', 10, 86400],
  ])('%s has its own limit of %i per %i s', async (rpc, max, seconds) => {
    const me = await db.createUser();
    // Spread the calls so the per-minute budget never triggers.
    for (let i = 0; i < max; i++) {
      at(i * 30);
      expect(await request(me, `/rpc/${rpc}`)).toBeNull();
    }
    at(max * 30);
    expect(await request(me, `/rpc/${rpc}`)).toEqual(limited(rpc));
    at(max * 30 + seconds * 2);
    expect(await request(me, `/rpc/${rpc}`)).toBeNull();
  });

  it('limits come from app_config and can be changed without a release', async () => {
    const me = await db.createUser();
    await db.sql(
      `update app_config set value = value || '{"requestsPerMinute": 3}' where key = 'limits'`,
    );
    try {
      at(0);
      const results = await burst(me, '/rpc/get_my_stats', 4);
      expect(results[3]).toEqual(limited('requests'));
    } finally {
      await db.sql(
        `update app_config set value = value - 'requestsPerMinute' where key = 'limits'`,
      );
    }
  });

  it('does not count read-only requests, the service role or get_app_config', async () => {
    const me = await db.createUser();
    at(0);
    for (let i = 0; i < 70; i++) expect(await request(me, '/profiles', true)).toBeNull();
    for (let i = 0; i < 70; i++) expect(await request(me, '/rpc/get_app_config')).toBeNull();
    await db.asService(async (q) => {
      await q(`select set_config('request.path', '/rpc/health_summary', true)`);
      for (let i = 0; i < 70; i++) await q('select bj.pre_request()');
    });
  });

  it('counters are removed with the account', async () => {
    const me = await db.createUser();
    at(0);
    await request(me, '/rpc/get_my_stats');
    expect(await db.sql('select 1 from request_counts where user_id = $1', [me])).not.toHaveLength(
      0,
    );
    await db.sql('delete from auth.users where id = $1', [me]);
    expect(await db.sql('select 1 from request_counts where user_id = $1', [me])).toHaveLength(0);
  });

  it('refuses RPCs called with GET, which would run read-only and uncounted (BJ-391)', async () => {
    const me = await db.createUser();
    at(0);
    expect(await request(me, '/rpc/get_my_stats', true, { method: 'GET' })).toEqual({
      code: 'invalid_payload',
      detail: { field: 'method' },
    });
    // Table reads with GET and get_app_config stay open.
    expect(await request(me, '/profiles', true, { method: 'GET' })).toBeNull();
    expect(await request(me, '/rpc/get_app_config', true, { method: 'GET' })).toBeNull();
  });

  it('failing calls are counted although the request rolls back (BJ-391)', async () => {
    const me = await db.createUser();
    const other = await db.createUser();
    at(0);
    await db.sql('select bj.mark_request_sketch()');
    const results: unknown[] = [];
    for (let i = 0; i < 301; i++) {
      results.push(await request(me, `/rpc/r${i % 7}`, false, { fail: true }));
    }
    expect(
      results.slice(0, 300).every((r) => (r as { code: string }).code === 'division by zero'),
    ).toBe(true);
    expect(results[300]).toEqual(limited('requests'));
    // Nothing of it reached the transactional counters.
    expect(await db.sql('select 1 from request_counts where user_id = $1', [me])).toEqual([]);
    expect(await request(other, '/rpc/get_my_stats')).toBeNull();
    // The next minute's mark starts a new window.
    at(60);
    await db.sql('select bj.mark_request_sketch()');
    expect(await request(me, '/rpc/get_my_stats')).toBeNull();
  });

  it('a stale mark (scheduler down) does not lock everyone out (BJ-391)', async () => {
    const me = await db.createUser();
    at(0);
    await db.sql('select bj.mark_request_sketch()');
    at(600);
    for (let i = 0; i < 400; i++) await request(me, `/rpc/x${i % 9}`, false, { fail: true });
    expect(await request(me, '/rpc/get_my_stats')).toBeNull();
  });
});
