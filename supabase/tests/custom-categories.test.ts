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
interface Snap {
  room: { id: string; code: string; settings: { categories: Cat[]; rounds: number } };
}

const custom = (name: string, dict: string | null = null): Cat => ({
  id: null,
  name,
  custom: true,
  dict,
});
const lib = (id: string): Cat => ({ id, name: 'x', custom: false, dict: null });
const customs = (n: number) =>
  Array.from({ length: n }, (_, i) => custom(`Egen kategori ${i + 1}`));
const classics = (n: number) => DEFAULT_CATEGORY_IDS.slice(0, n).map(lib);

const create = (uid: string, categories: Cat[]) =>
  db.rpc<Snap>(uid, 'create_room', { settings: { categories } });
const createFails = (uid: string, categories: unknown) =>
  failure(db, uid, 'create_room', { settings: { categories } });

describe('custom categories: free hosts ≤ 1 per room (BJ-202, BJ-467)', () => {
  it('1 custom category is fine, the 2nd → custom_category_limit { limit: 1 }', async () => {
    const free = await db.createUser();
    const s = await create(free, [...classics(2), ...customs(1)]);
    expect(s.room.settings.categories.filter((c) => c.custom)).toHaveLength(1);
    expect(await createFails(free, [...classics(2), ...customs(2)])).toEqual({
      code: 'custom_category_limit',
      detail: { field: 'categories', limit: 1 },
    });
  });

  it('the same limit applies to update_room_settings', async () => {
    const free = await db.createUser();
    const s = await create(free, classics(3));
    expect(
      await failure(db, free, 'update_room_settings', {
        roomId: s.room.id,
        settings: { categories: [...classics(3), ...customs(2)] },
      }),
    ).toEqual({ code: 'custom_category_limit', detail: { field: 'categories', limit: 1 } });
  });

  it('a forged client claim has no effect: unknown keys and fake library entries are refused', async () => {
    const free = await db.createUser();
    expect(
      await failure(db, free, 'create_room', { settings: { categories: customs(4), isPro: true } }),
    ).toEqual({ code: 'invalid_settings', detail: { field: 'isPro' } });
    // Posing as library categories needs a real library id …
    expect(
      await createFails(free, [
        { id: 'mina.egna', name: 'Godis', custom: false, dict: null },
        ...customs(1),
        ...classics(1),
      ]),
    ).toEqual({ code: 'invalid_settings', detail: { field: 'categories.0.id' } });
    // … and then the library's own name and dictionary are used, not the client's.
    const s = await create(free, [
      { id: 'klassiker.stad', name: 'Godis', custom: false, dict: 'sak' },
      ...classics(4)
        .filter((c) => c.id !== 'klassiker.stad')
        .slice(0, 1),
      ...customs(1),
    ]);
    expect(s.room.settings.categories[0]).toEqual({
      id: 'klassiker.stad',
      name: 'Stad',
      custom: false,
      dict: 'stad',
    });
  });
});

describe('custom categories: Pro hosts unlimited within 3–15 (BJ-202)', () => {
  it('a Pro host may use 15 custom categories; 16 categories → invalid_settings', async () => {
    const pro = await db.createUser();
    await db.grant(pro, 'pro');
    const s = await create(pro, customs(15));
    expect(s.room.settings.categories).toHaveLength(15);
    expect(await createFails(pro, customs(16))).toEqual({
      code: 'invalid_settings',
      detail: { field: 'categories' },
    });
    expect(await createFails(pro, customs(2))).toEqual({
      code: 'invalid_settings',
      detail: { field: 'categories' },
    });
  });

  it('uses the entitlement at call time: expired or revoked Pro → free limit', async () => {
    const host = await db.createUser();
    await db.grant(host, 'pro');
    await create(host, customs(5));
    await db.sql(`update entitlements set active = false where user_id = $1`, [host]);
    expect((await createFails(host, customs(5))).code).toBe('custom_category_limit');
    await db.sql(
      `update entitlements set active = true, expires_at = now() - interval '1 s' where user_id = $1`,
      [host],
    );
    expect((await createFails(host, customs(5))).code).toBe('custom_category_limit');
  });
});

describe('custom category names (BJ-202 AC1)', () => {
  it('2–30 characters, no surrounding whitespace', async () => {
    const uid = await db.createUser();
    for (const [name, field] of [
      ['X', 'categories.2.name'],
      ['x'.repeat(31), 'categories.2.name'],
      [' Kylen', 'categories.2.name'],
    ] as const) {
      expect(await createFails(uid, [...classics(2), custom(name)])).toEqual({
        code: 'invalid_settings',
        detail: { field },
      });
    }
    for (const name of ['Ab', 'y'.repeat(30)]) {
      const s = await create(uid, [...classics(2), custom(name)]);
      expect(s.room.settings.categories[2]?.name).toBe(name);
      await db.rpc(uid, 'leave_room', { roomId: s.room.id });
    }
  });

  it('unique in the room case-insensitively', async () => {
    const uid = await db.createUser();
    expect(
      await createFails(uid, [...classics(2), custom('Saker i kylen'), custom('SAKER I KYLEN')]),
    ).toEqual({
      code: 'invalid_settings',
      detail: { field: 'categories.3.name' },
    });
    expect(await createFails(uid, [...classics(3), custom('stad')])).toEqual({
      code: 'invalid_settings',
      detail: { field: 'categories.3.name' },
    });
  });

  it('may not reuse any library name, even one not in the room (use the library category)', async () => {
    const uid = await db.createUser();
    expect(await createFails(uid, [...classics(3), custom('Historisk  person')])).toEqual({
      code: 'invalid_settings',
      detail: { field: 'categories.3.name' },
    });
  });

  it('a Club drop name is reserved only once the drop is live (BJ-410)', async () => {
    const uid = await db.createUser();
    db.clock.set('2026-12-15T12:00:00Z');
    expect((await create(uid, [...classics(3), custom('Träningsform')])).room.id).toBeTruthy();
    db.clock.set('2027-01-02T12:00:00Z');
    expect(await createFails(uid, [...classics(3), custom('Träningsform')])).toEqual({
      code: 'invalid_settings',
      detail: { field: 'categories.3.name' },
    });
    db.clock.reset();
  });

  it('profanity in a custom name → profanity { field }', async () => {
    const uid = await db.createUser();
    expect(await createFails(uid, [...classics(3), custom('Ord som fuck')])).toEqual({
      code: 'profanity',
      detail: { field: 'categories.3.name' },
    });
  });

  it('custom categories never carry a dictionary', async () => {
    const uid = await db.createUser();
    const s = await create(uid, [...classics(2), custom('Saker man säger till en katt', 'djur')]);
    expect(s.room.settings.categories[2]).toEqual(custom('Saker man säger till en katt'));
  });
});

describe('host transfer to a free player (OQ-19)', () => {
  async function proRoomWithFreeHost() {
    const pro = await db.createUser();
    await db.grant(pro, 'pro');
    const s = await create(pro, customs(5));
    const free = await db.createUser();
    await db.rpc(free, 'join_room', { code: s.room.code });
    await db.rpc(pro, 'transfer_host', { roomId: s.room.id, userId: free });
    return { free, roomId: s.room.id };
  }

  it('the categories stay and other settings can still be changed', async () => {
    const { free, roomId } = await proRoomWithFreeHost();
    const s = await db.rpc<Snap>(free, 'update_room_settings', { roomId, settings: { rounds: 3 } });
    expect(s.room.settings.rounds).toBe(3);
    expect(s.room.settings.categories).toHaveLength(5);
  });

  it('changing the categories obeys the free limit', async () => {
    const { free, roomId } = await proRoomWithFreeHost();
    expect(
      await failure(db, free, 'update_room_settings', {
        roomId,
        settings: { categories: customs(4) },
      }),
    ).toEqual({ code: 'custom_category_limit', detail: { field: 'categories', limit: 1 } });
    const s = await db.rpc<Snap>(free, 'update_room_settings', {
      roomId,
      settings: { categories: [...classics(3), ...customs(1)] },
    });
    expect(s.room.settings.categories).toHaveLength(4);
  });
});
