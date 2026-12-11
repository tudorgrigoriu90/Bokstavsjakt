import { randomUUID } from 'node:crypto';
import { openTestDb } from './helpers/testdb';
import type { TestDb } from './helpers/testdb';

/**
 * BJ-340 · The Club subscription entitlement: product `club` from RevenueCat, with an expiry. It is
 * active only until `expires_at`, and get_entitlements reports it with that date (ADR 0009).
 */
let db: TestDb;
beforeAll(async () => {
  db = await openTestDb();
});
afterAll(async () => {
  await db.close();
});
afterEach(() => db.clock.reset());

const apply = (
  changes: unknown[],
  eventAt = '2026-12-01T10:00:00.000Z',
  type = 'INITIAL_PURCHASE',
) =>
  db.asService(async (q) =>
    q('select public.apply_entitlement_event($1::jsonb) as r', [
      JSON.stringify({ eventId: randomUUID(), type, eventAt, changes }),
    ]),
  );
const ents = (uid: string) =>
  db.rpc<{ pro: boolean; club: boolean; clubExpiresAt: string | null }>(
    uid,
    'get_entitlements',
    {},
  );

describe('Club entitlement (BJ-340)', () => {
  it('a subscription is active until it expires, then lapses on its own', async () => {
    const me = await db.createUser();
    expect(await ents(me)).toMatchObject({ club: false, clubExpiresAt: null });
    await apply([
      { userId: me, productId: 'club', active: true, expiresAt: '2027-01-01T10:00:00.000Z' },
    ]);
    db.clock.set('2026-12-15T10:00:00Z');
    expect(await ents(me)).toMatchObject({
      pro: false,
      club: true,
      clubExpiresAt: '2027-01-01T10:00:00.000Z',
    });
    const has = async () =>
      (await db.sql<{ v: boolean }>('select bj.has_club($1) as v', [me]))[0]?.v;
    expect(await has()).toBe(true);
    // Past the paid period without a RENEWAL event: no longer a member.
    db.clock.set('2027-01-02T10:00:00Z');
    expect(await ents(me)).toMatchObject({ club: false, clubExpiresAt: null });
    expect(await has()).toBe(false);
  });

  it('a renewal extends it and an EXPIRATION event ends it at once', async () => {
    const me = await db.createUser();
    await apply([
      { userId: me, productId: 'club', active: true, expiresAt: '2027-01-01T10:00:00.000Z' },
    ]);
    await apply(
      [{ userId: me, productId: 'club', active: true, expiresAt: '2027-02-01T10:00:00.000Z' }],
      '2027-01-01T10:00:00.000Z',
      'RENEWAL',
    );
    db.clock.set('2027-01-15T10:00:00Z');
    expect((await ents(me)).clubExpiresAt).toBe('2027-02-01T10:00:00.000Z');
    await apply(
      [{ userId: me, productId: 'club', active: false, expiresAt: '2027-01-15T09:00:00.000Z' }],
      '2027-01-15T09:00:00.000Z',
      'EXPIRATION',
    );
    expect((await ents(me)).club).toBe(false);
  });

  it('stays a member for 24 h past the expiry, so a late renewal webhook loses nothing (BJ-406)', async () => {
    const me = await db.createUser();
    await apply([
      { userId: me, productId: 'club', active: true, expiresAt: '2027-03-01T10:00:00.000Z' },
    ]);
    const has = async () =>
      (await db.sql<{ v: boolean }>('select bj.has_club($1) as v', [me]))[0]?.v;
    db.clock.set('2027-03-02T09:59:00Z');
    expect(await has()).toBe(true);
    expect(await ents(me)).toMatchObject({
      club: true,
      clubExpiresAt: '2027-03-01T10:00:00.000Z',
    });
    // The renewal arrives late: the new period counts from the store's date.
    await apply(
      [{ userId: me, productId: 'club', active: true, expiresAt: '2027-04-01T10:00:00.000Z' }],
      '2027-03-02T09:00:00.000Z',
      'RENEWAL',
    );
    expect((await ents(me)).clubExpiresAt).toBe('2027-04-01T10:00:00.000Z');
    db.clock.set('2027-04-02T10:00:00Z');
    expect(await has()).toBe(false);
    expect(await ents(me)).toMatchObject({ club: false, clubExpiresAt: null });
  });

  it('BILLING_ISSUE keeps the member in until the store grace ends; EXPIRATION still ends it (BJ-406)', async () => {
    const me = await db.createUser();
    await apply([
      { userId: me, productId: 'club', active: true, expiresAt: '2027-05-01T10:00:00.000Z' },
    ]);
    await apply(
      [{ userId: me, productId: 'club', active: true, expiresAt: '2027-05-17T10:00:00.000Z' }],
      '2027-05-01T10:05:00.000Z',
      'BILLING_ISSUE',
    );
    db.clock.set('2027-05-10T10:00:00Z');
    expect((await ents(me)).club).toBe(true);
    await apply(
      [{ userId: me, productId: 'club', active: false, expiresAt: '2027-05-11T10:00:00.000Z' }],
      '2027-05-11T10:00:00.000Z',
      'EXPIRATION',
    );
    db.clock.set('2027-05-11T10:01:00Z');
    expect((await ents(me)).club).toBe(false);
  });

  it('Club is separate from Pro: neither unlocks the other', async () => {
    const me = await db.createUser();
    await apply([{ userId: me, productId: 'pro', active: true, expiresAt: null }]);
    expect(await ents(me)).toMatchObject({ pro: true, club: false });
    const other = await db.createUser();
    await apply([
      { userId: other, productId: 'club', active: true, expiresAt: '2099-01-01T00:00:00.000Z' },
    ]);
    expect(await ents(other)).toMatchObject({ pro: false, club: true });
  });
});
