import { randomUUID } from 'node:crypto';
import { getClubDrops, DEFAULT_CATEGORY_IDS } from '@bokstavsjakt/content';
import { failure } from './helpers/errors';
import { openTestDb } from './helpers/testdb';
import type { TestDb } from './helpers/testdb';

/**
 * BJ-380 (audit REV-2) · A refunded Club membership takes back the drops it claimed; a normal
 * expiry keeps them (ADR 0009). A new purchase gives them back.
 */
let db: TestDb;
beforeAll(async () => {
  db = await openTestDb();
});
afterAll(async () => {
  await db.close();
});
afterEach(() => db.clock.reset());

const [dec] = getClubDrops('sv') as [ReturnType<typeof getClubDrops>[number]];
const decCat = dec.categories[0]?.id as string;
const lib = (id: string) => ({ id, name: 'x', custom: false, dict: null });
const settings = { categories: [...DEFAULT_CATEGORY_IDS.slice(0, 3), decCat].map(lib) };

const event = (
  uid: string,
  type: string,
  active: boolean,
  eventAt: string,
  cancelReason?: string,
) =>
  db.asService(async (q) =>
    q('select public.apply_entitlement_event($1::jsonb) as r', [
      JSON.stringify({
        eventId: randomUUID(),
        type,
        eventAt,
        changes: [
          { userId: uid, productId: 'club', active, expiresAt: '2027-01-10T12:00:00.000Z' },
        ],
        payload: cancelReason ? { cancelReason } : {},
      }),
    ]),
  );
const packs = async (uid: string) =>
  (await db.rpc<{ packs: string[] }>(uid, 'get_entitlements', {})).packs;
const member = async () => {
  const me = await db.createUser();
  db.clock.set('2026-12-10T12:00:00Z');
  await event(me, 'INITIAL_PURCHASE', true, '2026-12-10T11:00:00.000Z');
  expect(await packs(me)).toEqual([dec.id]); // claims the December drop
  return me;
};

describe('Club refund takes back the drops (BJ-380)', () => {
  it('REFUND switches the claimed drops off; hosting with one is refused (AC1)', async () => {
    const me = await member();
    await event(me, 'REFUND', false, '2026-12-11T11:00:00.000Z');
    db.clock.set('2026-12-11T12:00:00Z');
    expect(await packs(me)).toEqual([]);
    expect((await failure(db, me, 'create_room', { settings })).code).toBe('pack_required');
  });

  it('CANCELLATION by customer support is a refund too (AC1)', async () => {
    const me = await member();
    await event(me, 'CANCELLATION', false, '2026-12-11T11:00:00.000Z', 'CUSTOMER_SUPPORT');
    db.clock.set('2026-12-11T12:00:00Z');
    expect(await packs(me)).toEqual([]);
  });

  it('EXPIRATION and an ordinary cancellation keep the drops (AC2)', async () => {
    const a = await member();
    await event(a, 'EXPIRATION', false, '2026-12-11T11:00:00.000Z');
    const b = await member();
    await event(b, 'CANCELLATION', false, '2026-12-11T11:00:00.000Z', 'UNSUBSCRIBE');
    db.clock.set('2026-12-11T12:00:00Z');
    expect(await packs(a)).toEqual([dec.id]);
    expect(await packs(b)).toEqual([dec.id]);
  });

  it('a pack bought separately survives a Club refund', async () => {
    const me = await member();
    await db.sql(
      `update public.entitlements set source = 'revenuecat'
        where user_id = $1 and product_id = $2`,
      [me, `pack_${dec.id}`],
    );
    await event(me, 'REFUND', false, '2026-12-11T11:00:00.000Z');
    db.clock.set('2026-12-11T12:00:00Z');
    expect(await packs(me)).toEqual([dec.id]);
  });

  it('a stale refund (older than the last purchase) takes nothing back', async () => {
    const me = await member();
    await event(me, 'REFUND', false, '2026-12-01T11:00:00.000Z');
    expect(await packs(me)).toEqual([dec.id]);
  });

  it('a new purchase restores them; the job run twice changes nothing more (AC3)', async () => {
    const me = await member();
    await event(me, 'REFUND', false, '2026-12-11T11:00:00.000Z');
    await event(me, 'INITIAL_PURCHASE', true, '2026-12-12T11:00:00.000Z');
    db.clock.set('2026-12-12T12:00:00Z');
    await db.sql('select bj.club_drops_job()');
    await db.sql('select bj.club_drops_job()');
    expect(await packs(me)).toEqual([dec.id]);
    const rows = await db.sql<{ active: boolean; source: string }>(
      'select active, source from public.entitlements where user_id = $1 and product_id = $2',
      [me, `pack_${dec.id}`],
    );
    expect(rows).toEqual([{ active: true, source: 'club' }]);
    const log = await db.sql<{ n: number }>(
      `select count(*)::int as n from public.entitlement_log
        where user_id = $1 and product_id = $2`,
      [me, `pack_${dec.id}`],
    );
    expect(log[0]?.n).toBe(3); // claimed, taken back, restored
  });
});
