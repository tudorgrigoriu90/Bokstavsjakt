import { DEFAULT_CATEGORY_IDS, getClubDrops } from '@bokstavsjakt/content';
import { failure } from './helpers/errors';
import { openTestDb } from './helpers/testdb';
import type { TestDb } from './helpers/testdb';

/**
 * BJ-341 · Monthly Club drops: a themed pack goes live on the 1st of its month (Swedish time) for
 * Club members and "Alla paket" owners. Members keep the drops they received after Club lapses;
 * everyone else sees a preview and gets pack_required when hosting with it.
 */
let db: TestDb;
beforeAll(async () => {
  db = await openTestDb();
});
afterAll(async () => {
  await db.close();
});
afterEach(() => db.clock.reset());

interface Cat {
  id: string | null;
  name: string;
  custom: boolean;
  dict: string | null;
}
const lib = (id: string): Cat => ({ id, name: 'x', custom: false, dict: null });
const base = DEFAULT_CATEGORY_IDS.slice(0, 3).map(lib);
const drops = getClubDrops('sv');
const [dec, jan] = drops as [(typeof drops)[number], (typeof drops)[number]];
const settingsWith = (categoryId: string) => ({ categories: [...base, lib(categoryId)] });
const decCat = dec.categories[0]?.id as string;
const janCat = jan.categories[0]?.id as string;

const club = (uid: string, expiresAt: string) =>
  db.sql(
    `insert into public.entitlements (user_id, product_id, active, source, expires_at)
     values ($1, 'club', true, 'test', $2)
     on conflict (user_id, product_id) do update set active = true, expires_at = $2`,
    [uid, expiresAt],
  );
const packs = async (uid: string) =>
  (await db.rpc<{ packs: string[] }>(uid, 'get_entitlements', {})).packs;

describe('seed parity with packages/content', () => {
  it('drops, their months and categories', async () => {
    expect(
      await db.sql(
        `select d.pack_id as id, to_char(d.month, 'YYYY-MM') as month, p.name
           from club_drops d join packs p on p.id = d.pack_id order by d.month`,
      ),
    ).toEqual(drops.map((d) => ({ id: d.id, month: d.month, name: d.name.sv })));
    const rows = await db.sql(
      `select id, name, dict, pack_id from category_library
        where lang = 'sv' and pack_id in (select pack_id from club_drops) order by id collate "C"`,
    );
    expect(rows).toEqual(
      drops
        .flatMap((d) =>
          d.categories.map((c) => ({ id: c.id, name: c.name.sv, dict: c.dict, pack_id: d.id })),
        )
        .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)),
    );
  });
});

describe('Club drops (BJ-341)', () => {
  it('an active member gets each drop from the 1st of its month, Swedish time (AC1)', async () => {
    const me = await db.createUser();
    await club(me, '2027-06-01T00:00:00Z');
    db.clock.set('2026-12-31T22:59:00Z'); // 23:59 on 31 December in Stockholm
    expect(await packs(me)).toEqual([dec.id]);
    expect((await failure(db, me, 'create_room', { settings: settingsWith(janCat) })).code).toBe(
      'pack_required',
    );
    db.clock.set('2026-12-31T23:00:00Z'); // midnight on 1 January in Stockholm
    expect(await packs(me)).toEqual([dec.id, jan.id]);
    const s = await db.rpc<{ room: { settings: { categories: Cat[] } } }>(me, 'create_room', {
      settings: settingsWith(janCat),
    });
    expect(s.room.settings.categories[3]?.id).toBe(janCat);
  });

  it('non-members and Pro hosts get pack_required; other players need nothing', async () => {
    db.clock.set('2027-01-10T12:00:00Z');
    const free = await db.createUser();
    expect(await packs(free)).toEqual([]);
    expect(await failure(db, free, 'create_room', { settings: settingsWith(decCat) })).toEqual({
      code: 'pack_required',
      detail: { field: 'categories.3' },
    });
    const pro = await db.createUser();
    await db.grant(pro, 'pro');
    expect((await failure(db, pro, 'create_room', { settings: settingsWith(decCat) })).code).toBe(
      'pack_required',
    );
    const host = await db.createUser();
    await club(host, '2027-02-10T12:00:00Z');
    const s = await db.rpc<{ room: { code: string } }>(host, 'create_room', {
      settings: settingsWith(decCat),
    });
    await db.rpc(free, 'join_room', { code: s.room.code });
  });

  it('a lapsed member keeps the drops received while a member, but not later ones', async () => {
    const me = await db.createUser();
    await club(me, '2027-01-05T00:00:00Z');
    db.clock.set('2026-12-15T12:00:00Z');
    expect(await packs(me)).toEqual([dec.id]); // get_entitlements records the drop
    db.clock.set('2027-01-20T12:00:00Z'); // Club ran out on 5 January
    expect(await packs(me)).toEqual([dec.id]);
    expect((await failure(db, me, 'create_room', { settings: settingsWith(janCat) })).code).toBe(
      'pack_required',
    );
    await db.rpc(me, 'create_room', { settings: settingsWith(decCat) });
  });

  it('the monthly job records the new drop for every active member', async () => {
    const a = await db.createUser();
    const lapsed = await db.createUser();
    await club(a, '2027-03-01T00:00:00Z');
    await club(lapsed, '2026-12-20T00:00:00Z');
    db.clock.set('2027-01-01T00:05:00Z');
    await db.sql('select bj.club_drops_job()');
    const claims = await db.sql<{ user_id: string; product_id: string }>(
      `select user_id, product_id from entitlements
        where user_id = any ($1) and source = 'club' order by product_id`,
      [[a, lapsed]],
    );
    expect(claims).toEqual([
      { user_id: a, product_id: `pack_${dec.id}` },
      { user_id: a, product_id: `pack_${jan.id}` },
    ]);
  });

  it('"Alla paket" covers released drops but never a drop before its month', async () => {
    const all = await db.createUser();
    await db.grant(all, 'all_packs');
    db.clock.set('2026-12-10T12:00:00Z');
    const owned = await packs(all);
    expect(owned).toContain(dec.id);
    expect(owned).not.toContain(jan.id);
    expect((await failure(db, all, 'create_room', { settings: settingsWith(janCat) })).code).toBe(
      'pack_required',
    );
  });

  it('a received drop is a logged pack entitlement from Club, in the export', async () => {
    const me = await db.createUser();
    await club(me, '2027-06-01T00:00:00Z');
    db.clock.set('2026-12-10T12:00:00Z');
    await packs(me);
    await packs(me); // idempotent
    const exp = await db.rpc<{
      entitlements: { productId: string; source: string; active: boolean; expiresAt: null }[];
      entitlementLog: { productId: string; eventType: string }[];
    }>(me, 'export_my_data', {});
    expect(exp.entitlements).toContainEqual(
      expect.objectContaining({
        productId: `pack_${dec.id}`,
        source: 'club',
        active: true,
        expiresAt: null,
      }),
    );
    expect(exp.entitlementLog.filter((l) => l.productId === `pack_${dec.id}`)).toEqual([
      expect.objectContaining({ eventType: 'CLUB_DROP' }),
    ]);
  });
});
