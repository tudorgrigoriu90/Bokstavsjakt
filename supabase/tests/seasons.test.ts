import {
  CONTENT_LANGS,
  DEFAULT_CATEGORY_IDS,
  defaultCategoryIds,
  getSeasonalSets,
  isSeasonActive,
  labelIn,
} from '@bokstavsjakt/content';
import { failure } from './helpers/errors';
import { openTestDb } from './helpers/testdb';
import type { TestDb } from './helpers/testdb';

let db: TestDb;
beforeAll(async () => {
  db = await openTestDb();
});
afterAll(async () => {
  await db.close();
  db.clock.reset();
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
  // Every country with content (BJ-425): a new country's seasons migration is checked here too.
  it.each(CONTENT_LANGS)('seasonal categories (%s)', async (lang) => {
    const rows = await db.sql(
      `select id, name, dict, season_id from category_library
        where lang = $1 and season_id is not null order by id collate "C"`,
      [lang],
    );
    const expected = getSeasonalSets(lang)
      .flatMap((s) =>
        s.categories.map((c) => ({
          id: c.id,
          name: labelIn(c.name, lang),
          dict: c.dict,
          season_id: s.id,
        })),
      )
      .sort(byId);
    expect(rows).toEqual(expected);
  });

  it('season windows and countries', async () => {
    const rows = await db.sql(
      `select id, lang, from_month, from_day, to_month, to_day from seasonal_sets
        order by id collate "C"`,
    );
    expect(rows).toEqual(
      CONTENT_LANGS.flatMap((lang) => getSeasonalSets(lang))
        .map((s) => ({
          id: s.id,
          lang: s.lang,
          from_month: s.window.from.month,
          from_day: s.window.from.day,
          to_month: s.window.to.month,
          to_day: s.window.to.day,
        }))
        .sort(byId),
    );
  });
});

describe('Romanian seasons (BJ-357)', () => {
  const active = async (set: string, at: string) =>
    (await db.sql<{ a: boolean }>('select bj.season_active($1, $2) as a', [set, at]))[0]?.a;

  it('follow the Bucharest calendar like the content rule', async () => {
    // Midnight Bucharest = 22:00 UTC in winter (EET), 21:00 UTC in summer (EEST).
    const cases: [string, string, boolean][] = [
      ['sezon_martisor', '2026-02-28T21:59:59Z', false],
      ['sezon_martisor', '2026-02-28T22:00:00Z', true],
      ['sezon_martisor', '2026-03-31T20:59:59Z', true],
      ['sezon_martisor', '2026-03-31T21:00:00Z', false],
      ['sezon_craciun', '2027-01-07T21:59:59Z', true],
      ['sezon_craciun', '2027-01-07T22:00:00Z', false],
    ];
    for (const [id, at, expected] of cases) {
      const set = getSeasonalSets('ro').find((s) => s.id === id);
      expect(isSeasonActive(set as NonNullable<typeof set>, new Date(at))).toBe(expected);
      expect([id, at, await active(id, at)]).toEqual([id, at, expected]);
    }
  });

  it('a Romanian room may use a Romanian seasonal category in season only (free host)', async () => {
    const roBase = defaultCategoryIds('ro').slice(0, 3).map(lib);
    const cat = getSeasonalSets('ro').find((s) => s.id === 'sezon_craciun')?.categories[0]
      ?.id as string;
    const uid = await db.createUser();
    db.clock.set('2026-12-20T12:00:00Z');
    const s = await db.rpc<Snap>(uid, 'create_room', {
      settings: { language: 'ro', categories: [...roBase, lib(cat)] },
    });
    expect(s.room.settings.categories[3]?.name).toBe('Colind sau cântec de iarnă');
    db.clock.set('2026-08-20T12:00:00Z');
    expect(
      await db.rpcError(uid, 'create_room', {
        settings: { language: 'ro', categories: [...roBase, lib(cat)] },
      }),
    ).toMatchObject({ code: 'pro_required', detail: '{"field": "categories.3"}' });
    db.clock.reset();
  });

  it('Romania has no paid pack categories (OQ-70)', async () => {
    const rows = await db.sql(
      `select id from category_library where lang = 'ro' and pack_id is not null`,
    );
    expect(rows).toEqual([]);
  });
});

describe('seasonal sets (BJ-206)', () => {
  const jul = getSeasonalSets('sv').find((s) => s.id === 'sasong_jul');
  const julCat = jul?.categories[0]?.id as string;
  const settings = { categories: [...base, lib(julCat)] };

  const active = async (set: string, at: string) =>
    (await db.sql<{ a: boolean }>('select bj.season_active($1, $2) as a', [set, at]))[0]?.a;

  it('Stockholm calendar boundaries incl. DST match the content rule', async () => {
    // Midnight Stockholm = 23:00 UTC in winter (CET), 22:00 UTC in summer (CEST).
    const cases: [string, string, boolean][] = [
      ['sasong_jul', '2026-11-30T22:59:59Z', false],
      ['sasong_jul', '2026-11-30T23:00:00Z', true],
      ['sasong_jul', '2026-12-31T22:59:59Z', true],
      ['sasong_jul', '2026-12-31T23:00:00Z', false],
      ['sasong_mello', '2026-01-31T22:59:59Z', false],
      ['sasong_mello', '2026-01-31T23:00:00Z', true],
      ['sasong_mello', '2026-03-31T21:59:59Z', true], // after the March DST switch
      ['sasong_mello', '2026-03-31T22:00:00Z', false],
      ['sasong_midsommar', '2026-05-31T21:59:59Z', false],
      ['sasong_midsommar', '2026-05-31T22:00:00Z', true],
      ['sasong_midsommar', '2026-06-30T21:59:59Z', true],
      ['sasong_midsommar', '2026-06-30T22:00:00Z', false],
    ];
    for (const [id, at, expected] of cases) {
      const set = getSeasonalSets('sv').find((s) => s.id === id);
      expect(isSeasonActive(set as NonNullable<typeof set>, new Date(at))).toBe(expected);
      expect([id, at, await active(id, at)]).toEqual([id, at, expected]);
    }
    expect(await active('finns_inte', '2026-12-10T12:00:00Z')).toBe(false);
  });

  it('a window that wraps over new year', async () => {
    await db.sql(
      `insert into seasonal_sets (id, name, from_month, from_day, to_month, to_day)
       values ('test_vinter', 'Vinter', 12, 15, 1, 15)`,
    );
    expect(await active('test_vinter', '2026-12-20T12:00:00Z')).toBe(true);
    expect(await active('test_vinter', '2027-01-10T12:00:00Z')).toBe(true);
    expect(await active('test_vinter', '2027-02-01T12:00:00Z')).toBe(false);
  });

  it('free for everyone in season', async () => {
    db.clock.set('2026-12-01T00:00:00Z');
    const free = await db.createUser();
    const s = await db.rpc<Snap>(free, 'create_room', { settings });
    expect(s.room.settings.categories[3]?.id).toBe(julCat);
    db.clock.reset();
  });

  it('out of season → pro_required for free hosts, permanent for Pro, opened by the override flag', async () => {
    db.clock.set('2026-11-30T22:59:59Z');
    const free = await db.createUser();
    expect(await failure(db, free, 'create_room', { settings })).toEqual({
      code: 'pro_required',
      detail: { field: 'categories.3' },
    });
    const pro = await db.createUser();
    await db.grant(pro, 'pro');
    await db.rpc(pro, 'create_room', { settings });
    await db.sql(
      `update app_config set value = value || '{"seasonalOverride": true}' where key = 'flags'`,
    );
    await db.rpc(free, 'create_room', { settings });
    await db.sql(`update app_config set value = value - 'seasonalOverride' where key = 'flags'`);
    db.clock.reset();
  });

  it('a room keeps its seasonal categories after the season ends; changing them is re-checked', async () => {
    db.clock.set('2026-12-31T22:00:00Z');
    const free = await db.createUser();
    const s = await db.rpc<Snap>(free, 'create_room', { settings });
    db.clock.set('2027-01-01T10:00:00Z');
    const u = await db.rpc<Snap>(free, 'update_room_settings', {
      roomId: s.room.id,
      settings: { rounds: 2 },
    });
    expect(u.room.settings.rounds).toBe(2);
    expect(
      await failure(db, free, 'update_room_settings', {
        roomId: s.room.id,
        settings: { categories: [...settings.categories, lib(DEFAULT_CATEGORY_IDS[4] as string)] },
      }),
    ).toEqual({ code: 'pro_required', detail: { field: 'categories.3' } });
    db.clock.reset();
  });
});
