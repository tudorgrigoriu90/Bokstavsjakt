import { openTestDb } from './helpers/testdb';
import type { TestDb } from './helpers/testdb';

/**
 * BJ-160 · Public rooms and Snabbspel (FR-029): behind the `publicRooms` flag, only for players who
 * confirmed they are 13+, chat limited to phrases, and quick play joins the fullest open room.
 */
let db: TestDb;
beforeAll(async () => {
  db = await openTestDb();
});
afterAll(async () => {
  await db.close();
});

interface Snap {
  room: {
    id: string;
    code: string;
    hostId: string;
    settings: { chatMode: string; language: string };
  };
  players: { userId: string }[];
}
interface Listed {
  code: string;
  playerCount: number;
  maxPlayers: number;
  inGame: boolean;
  rounds: number;
  categoryCount: number;
}

const setFlag = (on: boolean) =>
  db.sql(
    `update app_config set value = jsonb_set(value, '{publicRooms}', $1::jsonb) where key = 'flags'`,
    [JSON.stringify(on)],
  );
const adult = () => db.createUser({ ageConfirmed: true });
const quick = (uid: string, p: Record<string, unknown> = {}) => db.rpc<Snap>(uid, 'quick_play', p);
const list = async (uid: string, p: Record<string, unknown> = {}) =>
  (await db.rpc<{ rooms: Listed[] }>(uid, 'list_public_rooms', p)).rooms;

beforeEach(async () => {
  await setFlag(true);
  await db.sql(`update rooms set state = 'CLOSED', closed_at = now() where state <> 'CLOSED'`);
});

describe('flag and age gate (BJ-160 AC1, AC2)', () => {
  it('is off by default: listing and quick play answer feature_disabled', async () => {
    await setFlag(false);
    const me = await adult();
    expect((await db.rpcError(me, 'list_public_rooms', {})).code).toBe('feature_disabled');
    expect((await db.rpcError(me, 'quick_play', {})).code).toBe('feature_disabled');
  });

  it('players who have not confirmed 13+ can neither see nor join public rooms', async () => {
    const host = await adult();
    const room = await quick(host);
    const kid = await db.createUser({ ageConfirmed: false });
    expect((await db.rpcError(kid, 'list_public_rooms', {})).code).toBe('age_required');
    expect((await db.rpcError(kid, 'quick_play', {})).code).toBe('age_required');
    // Not even with the code: join_room refuses the seat.
    expect((await db.rpcError(kid, 'join_room', { code: room.room.code })).code).toBe(
      'age_required',
    );
  });

  it('a public room can no longer be joined once the flag is switched off', async () => {
    const host = await adult();
    const room = await quick(host);
    await setFlag(false);
    const other = await adult();
    expect((await db.rpcError(other, 'join_room', { code: room.room.code })).code).toBe(
      'feature_disabled',
    );
  });
});

describe('Snabbspel matchmaking (BJ-160 AC3)', () => {
  it('creates a public phrases-only room in the requested language when none is open', async () => {
    const me = await adult();
    const snap = await quick(me, { lang: 'ro' });
    expect(snap.room.hostId).toBe(me);
    expect(snap.room.settings.language).toBe('ro');
    expect(snap.room.settings.chatMode).toBe('phrases');
    const row = await db.sql<{ is_public: boolean; password_hash: string | null }>(
      'select is_public, password_hash from rooms where id = $1',
      [snap.room.id],
    );
    expect(row).toEqual([{ is_public: true, password_hash: null }]);
    expect((snap as unknown as { room: { isPublic: boolean } }).room.isPublic).toBe(true); // BJ-383
  });

  it('joins the fullest open public room with space, in the same language', async () => {
    const [a, b, c, d, e] = [
      await adult(),
      await adult(),
      await adult(),
      await adult(),
      await adult(),
    ];
    const first = await quick(a);
    await db.sql('update rooms set max_players = 2 where id = $1', [first.room.id]);
    expect((await quick(b)).room.id).toBe(first.room.id);
    // The first room is full, so c gets a new public room.
    const second = await quick(c);
    expect(second.room.id).not.toBe(first.room.id);
    await db.sql('update rooms set max_players = 10 where id = $1', [first.room.id]);
    // Two players beat one: d goes to the fuller room.
    expect((await quick(d)).room.id).toBe(first.room.id);
    // Another language never matches.
    expect((await quick(e, { lang: 'ro' })).room.id).not.toBe(second.room.id);
  });

  it('never matches a private room', async () => {
    const host = await adult();
    const settings = (await db.sql<{ s: unknown }>("select bj.default_settings('sv') as s"))[0]?.s;
    const priv = await db.rpc<Snap>(host, 'create_room', { settings });
    const me = await adult();
    const snap = await quick(me);
    expect(snap.room.id).not.toBe(priv.room.id);
    expect(snap.room.hostId).toBe(me);
  });

  it('skips full rooms, rooms whose host blocked the player and rooms the player was kicked from', async () => {
    const host = await adult();
    const room = await quick(host);
    await db.sql('update rooms set max_players = 2 where id = $1', [room.room.id]);
    const second = await adult();
    expect((await quick(second)).room.id).toBe(room.room.id);
    const third = await adult();
    expect((await quick(third)).room.id).not.toBe(room.room.id);

    const host2 = await adult();
    const room2 = await quick(host2, { lang: 'ro' });
    const blocked = await adult();
    await db.rpc(host2, 'set_block', { userId: blocked, kind: 'block' });
    expect((await quick(blocked, { lang: 'ro' })).room.id).not.toBe(room2.room.id);

    // BJ-410: a player the host kicked is not matched with that room again.
    await db.sql(`update rooms set state = 'CLOSED', closed_at = now() where state <> 'CLOSED'`);
    const host3 = await adult();
    const room3 = await quick(host3, { lang: 'ro' });
    const kicked = await adult();
    expect((await quick(kicked, { lang: 'ro' })).room.id).toBe(room3.room.id);
    await db.rpc(host3, 'kick_player', { roomId: room3.room.id, userId: kicked, ban: false });
    expect((await quick(kicked, { lang: 'ro' })).room.id).not.toBe(room3.room.id);
  });

  it('a player already seated in a public room gets that room back', async () => {
    const me = await adult();
    const first = await quick(me);
    expect((await quick(me)).room.id).toBe(first.room.id);
  });

  it('rejects an unknown language', async () => {
    const me = await adult();
    expect((await db.rpcError(me, 'quick_play', { lang: 'xx' })).code).toBe('invalid_payload');
    expect((await db.rpcError(me, 'list_public_rooms', { extra: 1 })).code).toBe('invalid_payload');
  });
});

describe('list_public_rooms', () => {
  it('lists open public rooms with space in the language, fullest first', async () => {
    const a = await adult();
    const b = await adult();
    const c = await adult();
    const one = await quick(a);
    await db.sql('update rooms set max_players = 3 where id = $1', [one.room.id]);
    await quick(b); // joins room one
    const ro = await quick(c, { lang: 'ro' });
    const viewer = await adult();
    const rooms = await list(viewer);
    expect(rooms).toEqual([
      {
        code: one.room.code,
        playerCount: 2,
        maxPlayers: 3,
        inGame: false,
        rounds: 5,
        categoryCount: expect.any(Number),
      },
    ]);
    expect((await list(viewer, { lang: 'ro' })).map((r) => r.code)).toEqual([ro.room.code]);
    const d = await adult();
    await db.rpc(d, 'join_room', { code: one.room.code });
    expect(await list(viewer)).toEqual([]);
  });
});

describe('public rooms stay phrases-only and passwordless (BJ-160 AC2)', () => {
  it('the host cannot switch on free-text chat or add a password', async () => {
    const host = await adult();
    const snap = await quick(host);
    const settings = (
      await db.sql<{ settings: Record<string, unknown> }>(
        'select settings from rooms where id = $1',
        [snap.room.id],
      )
    )[0]?.settings;
    const freeErr = await db.rpcError(host, 'update_room_settings', {
      roomId: snap.room.id,
      settings: { ...settings, chatMode: 'free' },
    });
    expect(freeErr.code).toBe('invalid_settings');
    const pwErr = await db.rpcError(host, 'update_room_settings', {
      roomId: snap.room.id,
      settings,
      password: 'hemligt',
    });
    expect(pwErr.code).toBe('invalid_settings');
  });

  it('the host cannot add custom category names: strangers see phrases only (BJ-410)', async () => {
    const host = await adult();
    const snap = await quick(host);
    const [row] = await db.sql<{ settings: { categories: unknown[] } }>(
      'select settings from rooms where id = $1',
      [snap.room.id],
    );
    const categories = [
      ...(row?.settings.categories ?? []),
      { id: null, name: 'Egen sak', custom: true, dict: null },
    ];
    const err = await db.rpcError(host, 'update_room_settings', {
      roomId: snap.room.id,
      settings: { ...row?.settings, categories },
    });
    expect(err).toMatchObject({ code: 'invalid_settings' });
    expect(JSON.parse(err.detail ?? '{}')).toEqual({
      field: `categories.${categories.length - 1}.name`,
    });
  });
});
