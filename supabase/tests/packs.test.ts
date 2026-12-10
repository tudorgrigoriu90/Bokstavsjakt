import { DEFAULT_CATEGORY_IDS, getPacks } from '@bokstavsjakt/content';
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

interface Cat {
  id: string | null;
  name: string;
  custom: boolean;
  dict: string | null;
}
interface Snap {
  room: { id: string; code: string; settings: { categories: Cat[]; rounds: number } };
}

const lib = (id: string): Cat => ({ id, name: 'x', custom: false, dict: null });
const base = DEFAULT_CATEGORY_IDS.slice(0, 3).map(lib);
const byId = (a: { id: string }, b: { id: string }) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

describe('seed parity with packages/content', () => {
  it('packs', async () => {
    // Monthly Club drops are packs too, with their own parity test (club-drops.test.ts).
    const rows = await db.sql(
      `select id, name from packs where id not in (select pack_id from club_drops)
        order by id collate "C"`,
    );
    expect(rows).toEqual(
      getPacks('sv')
        .map((p) => ({ id: p.id, name: p.name.sv }))
        .sort(byId),
    );
  });

  it('pack categories', async () => {
    const rows = await db.sql(
      `select id, name, dict, pack_id from category_library
        where lang = 'sv' and pack_id is not null
          and pack_id not in (select pack_id from club_drops) order by id collate "C"`,
    );
    const expected = getPacks('sv')
      .flatMap((p) =>
        p.categories.map((c) => ({ id: c.id, name: c.name.sv, dict: c.dict, pack_id: p.id })),
      )
      .sort(byId);
    expect(rows).toEqual(expected);
  });
});

describe('category packs (BJ-205)', () => {
  const pack = getPacks('sv')[0];
  const packCat = pack?.categories[0]?.id as string;
  const settings = { categories: [...base, lib(packCat)] };

  it('without the pack → pack_required { field }, also for a Pro host', async () => {
    const free = await db.createUser();
    expect(await failure(db, free, 'create_room', { settings })).toEqual({
      code: 'pack_required',
      detail: { field: 'categories.3' },
    });
    const pro = await db.createUser();
    await db.grant(pro, 'pro');
    expect((await failure(db, pro, 'create_room', { settings })).code).toBe('pack_required');
  });

  it('the pack entitlement or all_packs unlocks it; other players need no pack', async () => {
    const owner = await db.createUser();
    await db.grant(owner, `pack_${pack?.id as string}`);
    const s = await db.rpc<Snap>(owner, 'create_room', { settings });
    expect(s.room.settings.categories[3]).toEqual({
      id: packCat,
      name: pack?.categories[0]?.name.sv,
      custom: false,
      dict: pack?.categories[0]?.dict,
    });
    const guest = await db.createUser();
    await db.rpc(guest, 'join_room', { code: s.room.code });
    const all = await db.createUser();
    await db.grant(all, 'all_packs');
    expect(
      (await db.rpc<Snap>(all, 'create_room', { settings })).room.settings.categories,
    ).toHaveLength(4);
  });
});
