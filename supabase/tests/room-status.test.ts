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
afterEach(() => db.clock.reset());

interface Status {
  rooms: { code: string; open: boolean; playerCount: number }[];
}

async function room() {
  const host = await db.createUser();
  const s = await db.rpc<{ room: { id: string; code: string } }>(host, 'create_room', {
    settings: {},
  });
  return { host, id: s.room.id, code: s.room.code };
}

describe('room_status (BJ-337, for BJ-142 "Senaste rum")', () => {
  it('reports open rooms with their seated players, closed and unknown codes as not open', async () => {
    const me = await db.createUser();
    const a = await room();
    const b = await room();
    const guest = await db.createUser();
    await db.rpc(guest, 'join_room', { code: a.code });
    await db.rpc(b.host, 'close_room', { roomId: b.id });

    const r = await db.rpc<Status>(me, 'room_status', { codes: [a.code, b.code, 'ZZZZZZ'] });
    expect(r).toEqual({
      rooms: [
        { code: a.code, open: true, playerCount: 2 },
        { code: b.code, open: false, playerCount: 0 },
        { code: 'ZZZZZZ', open: false, playerCount: 0 },
      ],
    });
    // Read-only: the caller has not joined anything.
    expect(await db.sql('select 1 from room_players where user_id = $1', [me])).toEqual([]);
    // A player who left is not counted.
    await db.rpc(guest, 'leave_room', { roomId: a.id });
    expect((await db.rpc<Status>(me, 'room_status', { codes: [a.code] })).rooms[0]).toEqual({
      code: a.code,
      open: true,
      playerCount: 1,
    });
  });

  it('validates the code list: 1–5 valid codes, no unknown keys', async () => {
    const me = await db.createUser();
    for (const codes of [
      [],
      ['ABCDE2', 'ABCDE3', 'ABCDE4', 'ABCDE5', 'ABCDE6', 'ABCDE7'],
      ['O0O0O0'],
    ]) {
      expect(await failure(db, me, 'room_status', { codes })).toEqual({
        code: 'invalid_payload',
        detail: { field: 'codes' },
      });
    }
    expect(await failure(db, me, 'room_status', { codes: [1] })).toEqual({
      code: 'invalid_payload',
      detail: { badType: 'codes' },
    });
    expect(await failure(db, me, 'room_status', {})).toEqual({
      code: 'invalid_payload',
      detail: { missingKey: 'codes' },
    });
    expect(await failure(db, me, 'room_status', { codes: ['ABCDE2'], all: true })).toEqual({
      code: 'invalid_payload',
      detail: { unknownKey: 'all' },
    });
  });

  it('is rate limited to 20 calls per hour per user', async () => {
    const me = await db.createUser();
    db.clock.set('2026-12-05T10:00:00Z');
    for (let i = 0; i < 20; i++) {
      await db.rpc(me, 'room_status', { codes: ['ABCDE2'] });
    }
    expect(await failure(db, me, 'room_status', { codes: ['ABCDE2'] })).toEqual({
      code: 'rate_limited',
      detail: { action: 'room_status' },
    });
    db.clock.set('2026-12-05T11:00:01Z');
    await expect(db.rpc(me, 'room_status', { codes: ['ABCDE2'] })).resolves.toBeDefined();
  });
});
