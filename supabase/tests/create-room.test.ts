import { DEFAULT_CATEGORY_IDS, getCategory, getCategoryLibrary } from '@bokstavsjakt/content';
import { PROTOCOL_VERSION } from '@bokstavsjakt/protocol';
import sv from '../../packages/game-core/src/languages/sv.json';
import { openTestDb } from './helpers/testdb';
import type { TestDb } from './helpers/testdb';

let db: TestDb;
beforeAll(async () => {
  db = await openTestDb();
});
afterAll(async () => {
  await db.close();
});

interface Snapshot {
  protocolVersion: number;
  serverNow: string;
  room: {
    id: string;
    code: string;
    hostId: string;
    state: string;
    stateVersion: number;
    settings: Record<string, unknown> & { categories: Record<string, unknown>[] };
    hasPassword: boolean;
    currentRound: number;
    totalRounds: number;
    deadlineAt: string | null;
    hostIsPro: boolean;
    isPublic: boolean;
  };
  players: Record<string, unknown>[];
  round: unknown;
  me: Record<string, unknown>;
  results: unknown;
}

const custom = (name: string) => ({ id: null, name, custom: true, dict: null });
const lib = (id: string) => ({ id, name: 'x', custom: false, dict: null });
const classics = (n = 8) => DEFAULT_CATEGORY_IDS.slice(0, n).map(lib);

const create = (uid: string, settings: Record<string, unknown> = {}, extra: object = {}) =>
  db.rpc<Snapshot>(uid, 'create_room', { settings, ...extra });
const createError = (uid: string, settings: unknown, extra: object = {}) =>
  db.rpcError(uid, 'create_room', { settings, ...extra });

const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

describe('create_room', () => {
  it('returns a LOBBY snapshot with defaults; the caller is host and first player', async () => {
    const uid = await db.createUser({ nickname: 'Alva', avatar: 'av07' });
    const s = await create(uid);
    expect(s.protocolVersion).toBe(PROTOCOL_VERSION);
    expect(s.serverNow).toMatch(ISO);
    expect(s.room).toMatchObject({
      code: expect.stringMatching(/^[A-HJKMNP-Z2-9]{6}$/),
      hostId: uid,
      state: 'LOBBY',
      stateVersion: 1,
      hasPassword: false,
      currentRound: 0,
      totalRounds: 5,
      deadlineAt: null,
      hostIsPro: false,
      isPublic: false,
    });
    expect(s.room.settings).toEqual({
      language: 'sv',
      maxPlayers: 6,
      rounds: 5,
      timePreset: 'normal',
      stopRule: 'all_filled',
      letters: sv.defaultPool,
      categories: DEFAULT_CATEGORY_IDS.map((id) => {
        const c = getCategory('sv', id);
        return { id, name: c?.name.sv, custom: false, dict: c?.dict };
      }),
      reviewTimer: 20,
      hostOverride: false,
      chatMode: 'phrases',
      soleSurvivorBonus: false,
      lateJoinScore: 'zero',
    });
    expect(s.players).toEqual([
      {
        userId: uid,
        nickname: 'Alva',
        avatar: 'av07',
        isHost: true,
        showProBadge: false,
        isConnected: true,
        scoreTotal: 0,
        joinedAt: expect.stringMatching(ISO),
        lastRoundPoints: null,
      },
    ]);
    expect(s.round).toBeNull();
    expect(s.results).toBeNull();
    expect(s.me).toEqual({
      userId: uid,
      submitted: false,
      reviewDoneForCurrent: false,
      isHost: true,
    });
    expect(JSON.stringify(s)).not.toMatch(/password_hash|\$2[ab]\$/);
  });

  it('creates the profile with defaults when the client has not yet', async () => {
    const uid = '00000000-0000-4000-8000-000000000001';
    await db.sql('insert into auth.users (id) values ($1)', [uid]);
    const s = await create(uid);
    expect(s.players[0]).toMatchObject({ nickname: 'Spelare', avatar: 'av01' });
  });

  it('accepts full custom settings and canonicalises library categories', async () => {
    const uid = await db.createUser();
    const s = await create(uid, {
      language: 'sv',
      maxPlayers: 4,
      rounds: 20,
      timePreset: 'snabb',
      stopRule: 'time_only',
      letters: ['Å', 'Ä', 'Ö'],
      categories: [
        { ...lib('klassiker.stad'), name: 'Hackad', dict: 'nope' },
        custom('Svenska  band'),
        lib('klassiker.djur'),
      ],
      reviewTimer: 0,
      hostOverride: true,
      chatMode: 'off',
      soleSurvivorBonus: true,
      lateJoinScore: 'lowest',
    });
    expect(s.room.settings).toMatchObject({
      maxPlayers: 4,
      rounds: 20,
      letters: ['Å', 'Ä', 'Ö'],
      reviewTimer: 0,
      lateJoinScore: 'lowest',
      categories: [
        { id: 'klassiker.stad', name: 'Stad', custom: false, dict: 'stad' },
        { id: null, name: 'Svenska  band', custom: true, dict: null },
        { id: 'klassiker.djur', name: 'Djur', custom: false, dict: 'djur' },
      ],
    });
    expect(s.room.totalRounds).toBe(20);
  });

  it('Gherkin: a free host cannot open a 50-player room (pro_required); Pro can, > 50 never', async () => {
    const free = await db.createUser();
    expect((await createError(free, { maxPlayers: 50 })).code).toBe('pro_required');
    expect((await createError(free, { maxPlayers: 7 })).code).toBe('pro_required');
    expect((await create(free, { maxPlayers: 6 })).room.settings.maxPlayers).toBe(6);
    const pro = await db.createUser();
    await db.grant(pro);
    const s = await create(pro, { maxPlayers: 50 });
    expect(s.room.settings.maxPlayers).toBe(50);
    expect(s.room.hostIsPro).toBe(true);
    expect(s.players[0]?.showProBadge).toBe(true);
    expect(await createError(pro, { maxPlayers: 51 })).toMatchObject({
      code: 'invalid_settings',
      detail: '{"field": "maxPlayers"}',
    });
  });

  const invalid: [string, unknown, string][] = [
    ['settings not an object', [], 'settings'],
    ['unknown settings key', { colour: 'red' }, 'colour'],
    ['language en', { language: 'en' }, 'language'],
    ['language not a string', { language: 1 }, 'language'],
    ['maxPlayers 1', { maxPlayers: 1 }, 'maxPlayers'],
    ['maxPlayers 2.5', { maxPlayers: 2.5 }, 'maxPlayers'],
    ['maxPlayers string', { maxPlayers: '4' }, 'maxPlayers'],
    ['rounds 0', { rounds: 0 }, 'rounds'],
    ['rounds 21', { rounds: 21 }, 'rounds'],
    ['rounds string', { rounds: '5' }, 'rounds'],
    ['unknown preset', { timePreset: 'turbo' }, 'timePreset'],
    ['preset not a string', { timePreset: 60 }, 'timePreset'],
    ['unknown stop rule', { stopRule: 'never' }, 'stopRule'],
    ['stop rule not a string', { stopRule: true }, 'stopRule'],
    ['review timer 15', { reviewTimer: 15 }, 'reviewTimer'],
    ['review timer string', { reviewTimer: '20' }, 'reviewTimer'],
    ['hostOverride not boolean', { hostOverride: 'yes' }, 'hostOverride'],
    ['soleSurvivorBonus not boolean', { soleSurvivorBonus: 1 }, 'soleSurvivorBonus'],
    ['unknown chat mode', { chatMode: 'voice' }, 'chatMode'],
    ['chat mode not a string', { chatMode: 0 }, 'chatMode'],
    ['unknown late join score', { lateJoinScore: 'max' }, 'lateJoinScore'],
    ['late join score not a string', { lateJoinScore: false }, 'lateJoinScore'],
    ['letters not an array', { letters: 'ABC' }, 'letters'],
    ['letters with a number', { letters: ['A', 1] }, 'letters'],
    ['empty letter pool', { letters: [] }, 'letters'],
    ['letter outside the alphabet', { letters: ['A', 'Ü'] }, 'letters'],
    ['duplicate letter', { letters: ['A', 'A'] }, 'letters'],
    ['2 categories', { categories: classics(2) }, 'categories'],
    ['16 categories', { categories: [...classics(8), ...classics(8)] }, 'categories'],
    ['categories not an array', { categories: {} }, 'categories'],
    ['category not an object', { categories: [...classics(3), 'Stad'] }, 'categories.3'],
    [
      'category with unknown key',
      { categories: [{ ...custom('Band'), x: 1 }, ...classics(3)] },
      'categories.0',
    ],
    [
      'category without custom flag',
      { categories: [{ id: null, name: 'Band' }, ...classics(3)] },
      'categories.0.custom',
    ],
    [
      'unknown library id',
      { categories: [...classics(3), lib('klassiker.nope')] },
      'categories.3.id',
    ],
    [
      'library category without id',
      { categories: [...classics(3), { ...lib('x'), id: null }] },
      'categories.3.id',
    ],
    ['custom name too short', { categories: [...classics(3), custom(' B ')] }, 'categories.3.name'],
    [
      'custom name too long',
      { categories: [...classics(3), custom('B'.repeat(31))] },
      'categories.3.name',
    ],
    [
      'custom name not a string',
      { categories: [...classics(3), { ...custom('x'), name: 5 }] },
      'categories.3.name',
    ],
    [
      'duplicate names, case-insensitive',
      { categories: [...classics(3), custom('STAD')] },
      'categories.3.name',
    ],
    [
      'custom category with an id',
      { categories: [...classics(3), { ...custom('Band'), id: 'x' }] },
      'categories.3.id',
    ],
    [
      'custom name with surrounding spaces',
      { categories: [...classics(3), custom(' Band')] },
      'categories.3.name',
    ],
    [
      'custom dict empty',
      { categories: [...classics(3), { ...custom('Band'), dict: '' }] },
      'categories.3.dict',
    ],
    ['null value', { rounds: null }, 'rounds'],
  ];
  it.each(invalid)('invalid_settings: %s', async (_name, settings, field) => {
    const uid = await db.createUser();
    expect(await createError(uid, settings)).toEqual({
      code: 'invalid_settings',
      detail: JSON.stringify({ field }).replace(':', ': '),
      sqlState: 'P0001',
    });
  });

  it('password: 4–12 characters, stored as bcrypt, never returned', async () => {
    const uid = await db.createUser();
    for (const password of ['abc', 'x'.repeat(13), 1234]) {
      expect(await createError(uid, {}, { password })).toMatchObject({
        code: 'invalid_settings',
        detail: '{"field": "password"}',
      });
    }
    const s = await create(uid, {}, { password: 'hemlig' });
    expect(s.room.hasPassword).toBe(true);
    const [row] = await db.sql<{ ok: boolean; bf: boolean }>(
      `select password_hash = extensions.crypt('hemlig', password_hash) as ok,
              password_hash like '$2a$%' as bf from rooms where id = $1`,
      [s.room.id],
    );
    expect(row).toEqual({ ok: true, bf: true });
    expect(JSON.stringify(s)).not.toContain('hemlig');
    expect((await create(uid, {}, { password: null })).room.hasPassword).toBe(false);
  });

  it('custom categories: > 1 without Pro → custom_category_limit; Pro unlimited', async () => {
    const free = await db.createUser();
    const four = [custom('Band'), custom('Bil'), custom('Glass'), custom('Gottepåse')];
    expect(
      await createError(free, { categories: [...classics(2), ...four.slice(0, 2)] }),
    ).toMatchObject({
      code: 'custom_category_limit',
      detail: '{"field": "categories", "limit": 1}',
    });
    expect(
      (await create(free, { categories: [...classics(2), ...four.slice(0, 1)] })).room.settings
        .categories,
    ).toHaveLength(3);
    const pro = await db.createUser();
    await db.grant(pro);
    expect((await create(pro, { categories: four })).room.settings.categories).toHaveLength(4);
  });

  it('a profane custom category name → profanity', async () => {
    await db.sql(`insert into profanity_terms (term) values ('skitord')`);
    const uid = await db.createUser();
    expect(
      await createError(uid, { categories: [...classics(3), custom('Skitord')] }),
    ).toMatchObject({
      code: 'profanity',
      detail: '{"field": "categories.3.name"}',
    });
  });

  it('pack categories need the pack (or all_packs)', async () => {
    await db.sql(`insert into packs (id, name) values ('jul', 'Jul & midsommar')`);
    await db.sql(
      `insert into category_library (lang, id, name, dict, pack_id) values ('sv', 'jul.tomte', 'Tomtenamn', null, 'jul')`,
    );
    const settings = { categories: [...classics(3), lib('jul.tomte')] };
    const uid = await db.createUser();
    expect(await createError(uid, settings)).toMatchObject({
      code: 'pack_required',
      detail: '{"field": "categories.3"}',
    });
    await db.grant(uid, 'pack_jul');
    expect((await create(uid, settings)).room.settings.categories).toHaveLength(4);
    const all = await db.createUser();
    await db.grant(all, 'all_packs');
    expect((await create(all, settings)).room.settings.categories).toHaveLength(4);
  });

  it('rate limit: the 11th room within one hour → rate_limited', async () => {
    const uid = await db.createUser();
    db.clock.set('2026-12-02T12:00:00Z');
    for (let i = 0; i < 10; i++) await create(uid);
    expect((await createError(uid, {})).code).toBe('rate_limited');
    db.clock.advance(3601);
    await create(uid);
    db.clock.reset();
  });

  it('a banned user → banned', async () => {
    const uid = await db.createUser();
    await db.sql(`update profiles set banned_until = now() + interval '1 hour' where id = $1`, [
      uid,
    ]);
    expect((await createError(uid, {})).code).toBe('banned');
  });

  it('strict payload: unknown keys, missing settings, non-object → invalid_payload', async () => {
    const uid = await db.createUser();
    expect((await db.rpcError(uid, 'create_room', { settings: {}, roomName: 'x' })).code).toBe(
      'invalid_payload',
    );
    expect((await db.rpcError(uid, 'create_room', {})).code).toBe('invalid_payload');
    expect((await db.rpcError(uid, 'create_room', [1])).code).toBe('invalid_payload');
  });

  it('without a user in the JWT → not_authenticated; anon cannot call it at all', async () => {
    await expect(
      db.admin(async (q) => {
        await q(`select set_config('request.jwt.claims', '{"role":"authenticated"}', true)`);
        await q('set local role authenticated');
        return q(`select public.create_room('{"settings":{}}')`);
      }),
    ).rejects.toThrow('not_authenticated');
    await expect(
      db.asAnon((q) => q(`select public.create_room('{"settings":{}}')`)),
    ).rejects.toThrow(/permission denied/);
  });

  it('room codes are unique among open rooms: collisions are redrawn, closed codes reusable', async () => {
    await db.sql(`
      create sequence bj.test_codes;
      create or replace function bj.generate_room_code() returns text language sql as $$
        select case when nextval('bj.test_codes') <= 2 then 'AAAAAA' else 'BBBBBB' end $$;`);
    try {
      const a = await db.createUser();
      expect((await create(a)).room.code).toBe('AAAAAA');
      expect((await create(a)).room.code).toBe('BBBBBB'); // AAAAAA taken → drawn again
      // Every further draw is BBBBBB, which is taken: give up after 10 attempts.
      await expect(create(a)).rejects.toThrow(/rooms_open_code_key/);
      await db.sql(`update rooms set state = 'CLOSED' where code = 'BBBBBB'`);
      expect((await create(a)).room.code).toBe('BBBBBB');
    } finally {
      await db.sql(`
        create or replace function bj.generate_room_code() returns text language sql volatile
        set search_path = '' as $$
          select pg_catalog.string_agg(
            pg_catalog.substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', bj.random_int(31) + 1, 1), '')
            from pg_catalog.generate_series(1, 6) $$;`);
    }
  });

  it('random codes use the whole unambiguous alphabet', async () => {
    const [r] = await db.sql<{ chars: string }>(
      `select string_agg(distinct c collate "C", '' order by c collate "C") as chars
         from (select bj.generate_room_code() as code from generate_series(1, 400)) s,
              regexp_split_to_table(code, '') c`,
    );
    expect(r?.chars).toBe('23456789ABCDEFGHJKMNPQRSTUVWXYZ');
    await expect(db.sql('select bj.random_int(0)')).rejects.toThrow('invalid_payload');
  });

  it('counts created rooms in usage_daily', async () => {
    const [r] = await db.sql<{ n: number }>('select sum(rooms_created)::int as n from usage_daily');
    const before = r?.n ?? 0;
    await create(await db.createUser());
    const [after] = await db.sql<{ n: number }>(
      'select sum(rooms_created)::int as n from usage_daily',
    );
    expect(after?.n).toBe(before + 1);
    await expect(db.sql(`select bj.bump_usage('nope')`)).rejects.toThrow('invalid_payload');
  });
});

describe('category library parity', () => {
  it('category_library equals packages/content', async () => {
    const rows = await db.sql<{ id: string; name: string; dict: string | null }>(
      `select id, name, dict from category_library where lang = 'sv' and pack_id is null and season_id is null order by id collate "C"`,
    );
    const expected = getCategoryLibrary('sv')
      .map((c) => ({ id: c.id, name: c.name.sv, dict: c.dict }))
      .sort((a, b) => (a.id < b.id ? -1 : 1));
    expect(rows).toEqual(expected);
  });
});
