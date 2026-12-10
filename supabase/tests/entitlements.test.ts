import { randomUUID } from 'node:crypto';
import { failure } from './helpers/errors';
import { openTestDb } from './helpers/testdb';
import type { TestDb } from './helpers/testdb';

let db: TestDb;
beforeAll(async () => {
  db = await openTestDb();
  await db.sql(
    `insert into packs (id, name) values ('melodifestivalen', 'Melodifestivalen'), ('jul', 'Jul')
     on conflict do nothing`,
  );
});
afterAll(async () => {
  await db.close();
});

interface Applied {
  duplicate: boolean;
  applied: number;
  stale: number;
  skipped: number;
}

const apply = (p: unknown) =>
  db.asService(async (q) => {
    const rows = await q<{ r: Applied }>('select public.apply_entitlement_event($1::jsonb) as r', [
      JSON.stringify(p),
    ]);
    return rows[0]?.r as Applied;
  });

const applyError = async (p: unknown) => {
  try {
    await apply(p);
  } catch (e) {
    return (e as Error).message;
  }
  throw new Error('expected failure');
};

const event = (over: Record<string, unknown> = {}) => ({
  eventId: randomUUID(),
  type: 'INITIAL_PURCHASE',
  eventAt: '2026-12-01T10:00:00.000Z',
  changes: [],
  payload: { productId: 'se.bokstavsjakt.pro', environment: 'PRODUCTION' },
  ...over,
});
const change = (
  userId: string,
  productId = 'pro',
  active = true,
  expiresAt: string | null = null,
) => ({
  userId,
  productId,
  active,
  expiresAt,
});

const ents = (uid: string) => db.rpc(uid, 'get_entitlements', {});
const rows = (uid: string) =>
  db.sql<{ product_id: string; active: boolean }>(
    'select product_id, active from entitlements where user_id = $1 order by product_id collate "C"',
    [uid],
  );
const log = (uid: string) =>
  db.sql<{ product_id: string; event_type: string; active: boolean; event_id: string | null }>(
    `select product_id, event_type, active, event_id from entitlement_log
      where user_id = $1 order by id`,
    [uid],
  );

describe('get_entitlements (BJ-260)', () => {
  it('a new user has nothing', async () => {
    const uid = await db.createUser();
    expect(await ents(uid)).toEqual({
      pro: false,
      packs: [],
      allPacks: false,
      club: false,
      clubExpiresAt: null,
    });
  });

  it('reports Pro, single packs and all_packs (which covers every pack, also later ones)', async () => {
    const uid = await db.createUser();
    await db.grant(uid, 'pro', 'pack_jul');
    expect(await ents(uid)).toEqual({
      pro: true,
      packs: ['jul'],
      allPacks: false,
      club: false,
      clubExpiresAt: null,
    });
    await db.grant(uid, 'all_packs');
    const allIds = async () =>
      (
        await db.sql<{ ids: string[] }>(
          // Monthly Club drops count once live (BJ-341).
          `select array_agg(id order by id) as ids from packs
            where id not in (select pack_id from club_drops) or bj.club_drop_live(id, now())`,
        )
      )[0]?.ids;
    expect(await ents(uid)).toEqual({
      pro: true,
      packs: await allIds(),
      allPacks: true,
      club: false,
      clubExpiresAt: null,
    });
    await db.sql(`insert into packs (id, name) values ('zz_nytt', 'Nytt paket')`);
    const withNew = (await ents(uid)) as { packs: string[] };
    expect(withNew.packs).toContain('zz_nytt');
    expect(withNew.packs).toEqual(await allIds());
    await db.sql(`delete from packs where id = 'zz_nytt'`);
  });

  it('Pro alone grants no pack; bj.has_pack follows the pack and all_packs entitlements', async () => {
    const uid = await db.createUser();
    await db.grant(uid, 'pro');
    const has = async (pack: string) =>
      (await db.sql<{ h: boolean }>('select bj.has_pack($1, $2) as h', [uid, pack]))[0]?.h;
    expect(await has('jul')).toBe(false);
    await db.grant(uid, 'pack_jul');
    expect(await has('jul')).toBe(true);
    expect(await has('melodifestivalen')).toBe(false);
    await db.grant(uid, 'all_packs');
    expect(await has('melodifestivalen')).toBe(true);
  });

  it('expired or inactive rows do not count', async () => {
    const uid = await db.createUser();
    await db.grant(uid, 'pro', 'all_packs');
    db.clock.set('2026-12-01T12:00:00Z');
    await db.sql(`update entitlements set expires_at = '2026-12-01T11:59:59Z' where user_id = $1`, [
      uid,
    ]);
    expect(await ents(uid)).toEqual({
      pro: false,
      packs: [],
      allPacks: false,
      club: false,
      clubExpiresAt: null,
    });
    db.clock.reset();
  });

  it('rejects unknown payload keys', async () => {
    const uid = await db.createUser();
    expect(await failure(db, uid, 'get_entitlements', { pro: true })).toEqual({
      code: 'invalid_payload',
      detail: { unknownKey: 'pro' },
    });
  });
});

describe('clients cannot write entitlements (RLS, FR-123)', () => {
  it('no insert/update for authenticated; reads only own rows; no access for anon', async () => {
    const a = await db.createUser();
    const b = await db.createUser();
    await db.grant(b, 'pro');
    await expect(
      db.asUser(a, (q) =>
        q(`insert into entitlements (user_id, product_id, active) values ($1, 'pro', true)`, [a]),
      ),
    ).rejects.toThrow(/permission denied/);
    await expect(
      db.asUser(a, (q) => q(`update entitlements set active = true where user_id = $1`, [a])),
    ).rejects.toThrow(/permission denied/);
    expect(await db.asUser(a, (q) => q('select * from entitlements'))).toEqual([]);
    await expect(db.asAnon((q) => q('select * from entitlements'))).rejects.toThrow(
      /permission denied/,
    );
    for (const t of ['entitlement_log', 'entitlement_events']) {
      await expect(db.asUser(a, (q) => q(`select * from ${t}`))).rejects.toThrow(
        /permission denied/,
      );
    }
  });

  it('apply_entitlement_event is for service_role only', async () => {
    const uid = await db.createUser();
    // Not even executable by app users (BJ-316); the function's own role check stays as a second
    // line of defence and answers not_authenticated to anything but service_role.
    await expect(
      db.rpc(uid, 'apply_entitlement_event', event({ changes: [change(uid)] })),
    ).rejects.toThrow(/permission denied/);
    await db.sql(
      'grant execute on function public.apply_entitlement_event(jsonb) to authenticated',
    );
    expect(
      await failure(db, uid, 'apply_entitlement_event', event({ changes: [change(uid)] })),
    ).toMatchObject({ code: 'not_authenticated' });
    await db.sql('call bj.lockdown()');
    await expect(
      db.asAnon((q) => q(`select public.apply_entitlement_event('{}'::jsonb)`)),
    ).rejects.toThrow(/permission denied/);
    expect(await ents(uid)).toMatchObject({ pro: false });
  });
});

describe('apply_entitlement_event (webhook, BJ-260)', () => {
  it('a purchase activates and logs; a refund deactivates and logs', async () => {
    const uid = await db.createUser();
    const buy = event({ changes: [change(uid)] });
    expect(await apply(buy)).toEqual({ duplicate: false, applied: 1, stale: 0, skipped: 0 });
    expect(await ents(uid)).toMatchObject({ pro: true });
    const refund = event({
      type: 'CANCELLATION',
      eventAt: '2026-12-02T10:00:00.000Z',
      changes: [change(uid, 'pro', false)],
    });
    expect(await apply(refund)).toMatchObject({ applied: 1 });
    expect(await ents(uid)).toMatchObject({ pro: false });
    expect(await log(uid)).toEqual([
      { product_id: 'pro', event_type: 'INITIAL_PURCHASE', active: true, event_id: buy.eventId },
      { product_id: 'pro', event_type: 'CANCELLATION', active: false, event_id: refund.eventId },
    ]);
    const [l] = await db.sql<{ payload: unknown }>(
      'select payload from entitlement_log where event_id = $1',
      [buy.eventId],
    );
    expect(l?.payload).toEqual(buy.payload);
  });

  it('is idempotent by event id', async () => {
    const uid = await db.createUser();
    const e = event({ changes: [change(uid, 'pack_jul')] });
    await apply(e);
    expect(await apply(e)).toEqual({ duplicate: true, applied: 0, stale: 0, skipped: 0 });
    expect(await log(uid)).toHaveLength(1);
  });

  it('an older event never overwrites a newer one (out-of-order delivery)', async () => {
    const uid = await db.createUser();
    await apply(
      event({
        type: 'EXPIRATION',
        eventAt: '2026-12-05T00:00:00.000Z',
        changes: [change(uid, 'pro', false)],
      }),
    );
    expect(
      await apply(event({ eventAt: '2026-12-04T00:00:00.000Z', changes: [change(uid)] })),
    ).toMatchObject({ applied: 0, stale: 1 });
    expect(await rows(uid)).toEqual([{ product_id: 'pro', active: false }]);
  });

  it('a subscription keeps access until expires_at', async () => {
    const uid = await db.createUser();
    await apply(event({ changes: [change(uid, 'pro', true, '2026-12-10T00:00:00.000Z')] }));
    db.clock.set('2026-12-09T23:59:59Z');
    expect(await ents(uid)).toMatchObject({ pro: true });
    db.clock.set('2026-12-10T00:00:00Z');
    expect(await ents(uid)).toMatchObject({ pro: false });
    db.clock.reset();
  });

  it('skips users without a profile (deleted accounts) but records the event', async () => {
    const ghost = randomUUID();
    const e = event({ changes: [change(ghost)] });
    expect(await apply(e)).toEqual({ duplicate: false, applied: 0, stale: 0, skipped: 1 });
    expect(
      await db.sql('select outcome from entitlement_events where event_id = $1', [e.eventId]),
    ).toEqual([{ outcome: { applied: 0, stale: 0, skipped: 1 } }]);
  });

  it('a TRANSFER moves the active entitlements to the new user', async () => {
    const from = await db.createUser();
    const to = await db.createUser();
    await apply(event({ changes: [change(from), change(from, 'pack_jul')] }));
    const t = event({
      type: 'TRANSFER',
      eventAt: '2026-12-03T00:00:00.000Z',
      transfer: { from: [from], to: [to], productIds: null },
    });
    expect(await apply(t)).toMatchObject({ applied: 4 });
    expect(await rows(from)).toEqual([
      { product_id: 'pack_jul', active: false },
      { product_id: 'pro', active: false },
    ]);
    expect(await rows(to)).toEqual([
      { product_id: 'pack_jul', active: true },
      { product_id: 'pro', active: true },
    ]);
  });

  it('a TRANSFER with entitlement ids moves only those', async () => {
    const from = await db.createUser();
    const to = await db.createUser();
    await apply(event({ changes: [change(from), change(from, 'pack_jul')] }));
    await apply(
      event({
        type: 'TRANSFER',
        eventAt: '2026-12-03T00:00:00.000Z',
        transfer: { from: [from], to: [to], productIds: ['pro'] },
      }),
    );
    expect(await rows(to)).toEqual([{ product_id: 'pro', active: true }]);
    expect(await rows(from)).toEqual([
      { product_id: 'pack_jul', active: true },
      { product_id: 'pro', active: false },
    ]);
  });

  it('direct operator changes are logged as "direct"', async () => {
    const uid = await db.createUser();
    await db.grant(uid, 'pro');
    await db.sql(`update entitlements set updated_at = now() where user_id = $1`, [uid]);
    expect(await log(uid)).toEqual([
      { product_id: 'pro', event_type: 'direct', active: true, event_id: null },
    ]);
  });

  it.each([
    [{ type: 'X', eventAt: 'x' }, 'invalid_payload'],
    [{ eventId: 'e', type: 'X', eventAt: 'not a date' }, 'invalid_payload'],
    [{ eventId: 'e2', type: 'X', eventAt: '2026-12-01T00:00:00Z', changes: {} }, 'invalid_payload'],
    [
      { eventId: 'e3', type: 'X', eventAt: '2026-12-01T00:00:00Z', changes: [{ userId: 'x' }] },
      'invalid_payload',
    ],
    [
      {
        eventId: 'e4',
        type: 'X',
        eventAt: '2026-12-01T00:00:00Z',
        changes: [{ userId: randomUUID(), productId: 'gold', active: true }],
      },
      'invalid_payload',
    ],
    [
      { eventId: 'e5', type: 'TRANSFER', eventAt: '2026-12-01T00:00:00Z', transfer: { from: [] } },
      'invalid_payload',
    ],
  ])('malformed %j → %s', async (p, code) => {
    expect(await applyError(p)).toBe(code);
  });

  it('the store product id check keeps rows to known shapes', async () => {
    const uid = await db.createUser();
    await expect(
      db.sql(`insert into entitlements (user_id, product_id, active) values ($1, 'gold', true)`, [
        uid,
      ]),
    ).rejects.toThrow(/entitlements_product_id_check/);
  });
});
