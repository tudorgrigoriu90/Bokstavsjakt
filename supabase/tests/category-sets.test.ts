import { randomUUID } from 'node:crypto';
import { DEFAULT_CATEGORY_IDS } from '@bokstavsjakt/content';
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
interface CategorySet {
  id: string;
  name: string;
  categories: Cat[];
  updatedAt: string;
}

const lib = (id: string): Cat => ({ id, name: 'x', custom: false, dict: null });
const custom = (name: string): Cat => ({ id: null, name, custom: true, dict: null });
const cats = [...DEFAULT_CATEGORY_IDS.slice(0, 3).map(lib), custom('Saker i en ryggsäck')];

const save = (uid: string, p: Record<string, unknown>) =>
  db.rpc<CategorySet>(uid, 'save_category_set', { categories: cats, ...p });
const list = async (uid: string) =>
  (await db.rpc<{ sets: CategorySet[] }>(uid, 'list_category_sets', {})).sets;

async function proUser() {
  const uid = await db.createUser();
  await db.grant(uid, 'pro');
  return uid;
}

describe('save_category_set (BJ-203)', () => {
  it('creates a set with canonical categories and returns the CategorySet', async () => {
    const uid = await proUser();
    db.clock.set('2026-12-04T10:00:00Z');
    const s = await save(uid, { name: 'Fredagsmys' });
    expect(s).toEqual({
      id: expect.any(String),
      name: 'Fredagsmys',
      categories: [
        { id: 'klassiker.stad', name: 'Stad', custom: false, dict: 'stad' },
        { id: 'klassiker.land', name: 'Land', custom: false, dict: 'land' },
        { id: 'klassiker.flod-sjo', name: 'Flod eller sjö', custom: false, dict: 'vatten' },
        custom('Saker i en ryggsäck'),
      ],
      updatedAt: '2026-12-04T10:00:00.000Z',
    });
    expect(await list(uid)).toEqual([s]);
    db.clock.reset();
  });

  it('updates the caller’s own set by id (rename, new categories) without counting toward the limit', async () => {
    const uid = await proUser();
    const s = await save(uid, { name: 'Skolan' });
    const u = await save(uid, { id: s.id, name: 'Skolan 2', categories: cats.slice(0, 3) });
    expect(u).toMatchObject({ id: s.id, name: 'Skolan 2' });
    expect(u.categories).toHaveLength(3);
    expect(await list(uid)).toHaveLength(1);
  });

  it('without Pro → pro_required (also for updates)', async () => {
    const free = await db.createUser();
    expect(await failure(db, free, 'save_category_set', { name: 'Kul', categories: cats })).toEqual(
      {
        code: 'pro_required',
        detail: { field: 'categorySets' },
      },
    );
  });

  it('the 51st set → set_limit { limit: 50 }; updating one at the limit still works', async () => {
    const uid = await proUser();
    await db.sql(
      `insert into category_sets (owner_id, name, categories)
       select $1, 'Set ' || g, '[]' from generate_series(1, 50) g`,
      [uid],
    );
    expect(
      await failure(db, uid, 'save_category_set', { name: 'Ett till', categories: cats }),
    ).toEqual({ code: 'set_limit', detail: { limit: 50 } });
    const [one] = await db.sql<{ id: string }>(
      `select id from category_sets where owner_id = $1 and name = 'Set 7'`,
      [uid],
    );
    expect((await save(uid, { id: one?.id, name: 'Set sju' })).name).toBe('Set sju');
  });

  it('name: trimmed 2–30 characters, profanity-filtered, unique per owner case-insensitively', async () => {
    const uid = await proUser();
    for (const name of ['A', 'x'.repeat(31), ' Kul', 'Kul ']) {
      expect(await failure(db, uid, 'save_category_set', { name, categories: cats })).toEqual({
        code: 'invalid_settings',
        detail: { field: 'name' },
      });
    }
    expect(
      await failure(db, uid, 'save_category_set', { name: 'fuck it', categories: cats }),
    ).toEqual({
      code: 'profanity',
      detail: { field: 'name' },
    });
    const first = await save(uid, { name: 'Jul' });
    expect(await failure(db, uid, 'save_category_set', { name: 'JUL', categories: cats })).toEqual({
      code: 'invalid_settings',
      detail: { field: 'name' },
    });
    // Renaming a set to its own name in another case is fine; another user may use the name.
    expect((await save(uid, { id: first.id, name: 'JUL' })).name).toBe('JUL');
    expect((await save(await proUser(), { name: 'Jul' })).name).toBe('Jul');
  });

  it('categories follow the room rules (3–15, library ids, custom names, profanity)', async () => {
    const uid = await proUser();
    const bad = (categories: unknown) =>
      failure(db, uid, 'save_category_set', { name: 'Test', categories });
    expect(await bad(cats.slice(0, 2))).toEqual({
      code: 'invalid_settings',
      detail: { field: 'categories' },
    });
    expect(await bad({})).toEqual({ code: 'invalid_settings', detail: { field: 'categories' } });
    expect(await bad([...cats, lib('finns.inte')])).toEqual({
      code: 'invalid_settings',
      detail: { field: 'categories.4.id' },
    });
    expect(await bad([...cats, custom('Stad')])).toEqual({
      code: 'invalid_settings',
      detail: { field: 'categories.4.name' },
    });
    expect(await bad([...cats, custom('Fittor i stan')])).toEqual({
      code: 'profanity',
      detail: { field: 'categories.4.name' },
    });
  });

  it('another user’s id behaves like a missing id: a new set, the other set untouched', async () => {
    const a = await proUser();
    const b = await proUser();
    const theirs = await save(b, { name: 'Bs set' });
    const mine = await save(a, { id: theirs.id, name: 'Mitt set' });
    expect(mine.id).not.toBe(theirs.id);
    expect(await list(b)).toEqual([theirs]);
    const fresh = await save(a, { id: randomUUID(), name: 'Nytt' });
    expect((await list(a)).map((s) => s.id).sort()).toEqual([mine.id, fresh.id].sort());
  });

  it('rejects unknown and missing keys', async () => {
    const uid = await proUser();
    expect(
      await failure(db, uid, 'save_category_set', { name: 'X1', categories: cats, x: 1 }),
    ).toEqual({ code: 'invalid_payload', detail: { unknownKey: 'x' } });
    expect(await failure(db, uid, 'save_category_set', { categories: cats })).toEqual({
      code: 'invalid_payload',
      detail: { missingKey: 'name' },
    });
    expect(
      await failure(db, uid, 'save_category_set', { id: 'nope', name: 'X1', categories: cats }),
    ).toEqual({ code: 'invalid_payload', detail: { badType: 'id' } });
  });
});

describe('list / delete after a refund and RLS (BJ-203, OQ-18)', () => {
  it('sets stay listable and deletable without Pro; saving needs Pro again', async () => {
    const uid = await proUser();
    const s = await save(uid, { name: 'Behålls' });
    await db.sql(`update entitlements set active = false where user_id = $1`, [uid]);
    expect(await list(uid)).toEqual([s]);
    expect(
      (await failure(db, uid, 'save_category_set', { id: s.id, name: 'Ny', categories: cats }))
        .code,
    ).toBe('pro_required');
    expect(await db.rpc(uid, 'delete_category_set', { id: s.id })).toEqual({ ok: true });
    expect(await list(uid)).toEqual([]);
  });

  it('lists newest edit first and only the caller’s sets', async () => {
    const uid = await proUser();
    db.clock.set('2026-12-04T10:00:00Z');
    const a = await save(uid, { name: 'Äldst' });
    db.clock.advance(60);
    const b = await save(uid, { name: 'Nyast' });
    db.clock.reset();
    expect((await list(uid)).map((s) => s.id)).toEqual([b.id, a.id]);
    expect(await list(await db.createUser())).toEqual([]);
  });

  it('delete is idempotent and cannot touch another user’s set', async () => {
    const a = await proUser();
    const b = await proUser();
    const theirs = await save(b, { name: 'Bs' });
    expect(await db.rpc(a, 'delete_category_set', { id: theirs.id })).toEqual({ ok: true });
    expect(await list(b)).toHaveLength(1);
    expect(await db.rpc(b, 'delete_category_set', { id: theirs.id })).toEqual({ ok: true });
    expect(await db.rpc(b, 'delete_category_set', { id: theirs.id })).toEqual({ ok: true });
    expect(await failure(db, b, 'delete_category_set', {})).toEqual({
      code: 'invalid_payload',
      detail: { missingKey: 'id' },
    });
    expect(await failure(db, b, 'list_category_sets', { all: true })).toEqual({
      code: 'invalid_payload',
      detail: { unknownKey: 'all' },
    });
  });

  it('RLS: owners read only their own rows and nobody writes directly', async () => {
    const a = await proUser();
    const b = await proUser();
    await save(b, { name: 'Hemligt' });
    expect(await db.asUser(a, (q) => q('select * from category_sets'))).toEqual([]);
    expect(await db.asUser(b, (q) => q('select name from category_sets'))).toEqual([
      { name: 'Hemligt' },
    ]);
    await expect(
      db.asUser(a, (q) =>
        q(`insert into category_sets (owner_id, name, categories) values ($1, 'X', '[]')`, [a]),
      ),
    ).rejects.toThrow(/permission denied/);
    await expect(db.asUser(b, (q) => q(`delete from category_sets`))).rejects.toThrow(
      /permission denied/,
    );
  });
});
