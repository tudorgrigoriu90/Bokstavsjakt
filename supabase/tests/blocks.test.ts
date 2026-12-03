import { randomUUID } from 'node:crypto';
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

interface Blocks {
  blocks: { userId: string; nickname: string; kind: 'mute' | 'block' }[];
}

const setBlock = (uid: string, userId: string, kind: 'mute' | 'block' | null) =>
  db.rpc(uid, 'set_block', { userId, kind });
const list = (uid: string) => db.rpc<Blocks>(uid, 'list_blocks', {});

describe('set_block / list_blocks (BJ-232)', () => {
  it('mutes, upgrades to a block, and removes with null', async () => {
    const me = await db.createUser();
    const other = await db.createUser({ nickname: 'Bråkstake' });
    expect(await list(me)).toEqual({ blocks: [] });
    expect(await setBlock(me, other, 'mute')).toEqual({ ok: true });
    expect(await list(me)).toEqual({
      blocks: [{ userId: other, nickname: 'Bråkstake', kind: 'mute' }],
    });
    await setBlock(me, other, 'block');
    expect((await list(me)).blocks).toEqual([
      { userId: other, nickname: 'Bråkstake', kind: 'block' },
    ]);
    expect(await setBlock(me, other, null)).toEqual({ ok: true });
    expect(await list(me)).toEqual({ blocks: [] });
    // Removing again is a no-op.
    expect(await setBlock(me, other, null)).toEqual({ ok: true });
  });

  it('lists only my own rows, newest first', async () => {
    const me = await db.createUser();
    const other = await db.createUser();
    const a = await db.createUser();
    const b = await db.createUser();
    db.clock.set('2026-12-01T10:00:00Z');
    await setBlock(me, a, 'block');
    db.clock.set('2026-12-01T11:00:00Z');
    await setBlock(me, b, 'mute');
    db.clock.reset();
    await setBlock(other, me, 'block');
    expect((await list(me)).blocks.map((x) => x.userId)).toEqual([b, a]);
    expect((await list(other)).blocks.map((x) => x.userId)).toEqual([me]);
  });

  it('RLS: a client reads only its own rows and cannot write directly', async () => {
    const me = await db.createUser();
    const other = await db.createUser();
    await setBlock(other, me, 'block');
    expect(await db.asUser(me, (q) => q('select * from blocks'))).toEqual([]);
    await expect(
      db.asUser(me, (q) =>
        q(`insert into blocks (user_id, blocked_user_id, kind) values ($1, $2, 'block')`, [
          me,
          other,
        ]),
      ),
    ).rejects.toThrow(/permission denied/);
    await expect(
      db.asUser(other, (q) => q('delete from blocks where user_id = $1', [other])),
    ).rejects.toThrow(/permission denied/);
  });

  it('a blocked user cannot join my room; unblocking lets them in (AC 2)', async () => {
    const host = await db.createUser();
    const guest = await db.createUser();
    const snap = await db.rpc<{ room: { code: string } }>(host, 'create_room', { settings: {} });
    await setBlock(host, guest, 'block');
    expect((await failure(db, guest, 'join_room', { code: snap.room.code })).code).toBe('blocked');
    await setBlock(host, guest, 'mute');
    await expect(db.rpc(guest, 'join_room', { code: snap.room.code })).resolves.toBeTruthy();
  });

  it.each([
    [{ userId: undefined, kind: 'mute' }, { missingKey: 'userId' }],
    [{ userId: 'x', kind: 'mute' }, { badType: 'userId' }],
    [{ kind: 'block', userId: null }, { missingKey: 'userId' }],
    [{ kind: 'ignore' }, { field: 'kind' }],
    [{ kind: 3 }, { badType: 'kind' }],
    [{ kind: 'mute', extra: 1 }, { unknownKey: 'extra' }],
  ])('invalid %j → invalid_payload %j', async (over, detail) => {
    const me = await db.createUser();
    const other = await db.createUser();
    expect(await failure(db, me, 'set_block', { userId: other, ...over })).toEqual({
      code: 'invalid_payload',
      detail,
    });
  });

  it('kind is required (null removes, absent is an error)', async () => {
    const me = await db.createUser();
    const other = await db.createUser();
    expect(await failure(db, me, 'set_block', { userId: other })).toEqual({
      code: 'invalid_payload',
      detail: { missingKey: 'kind' },
    });
  });

  it('cannot block yourself or an unknown user', async () => {
    const me = await db.createUser();
    for (const userId of [me, randomUUID()]) {
      expect(await failure(db, me, 'set_block', { userId, kind: 'block' })).toEqual({
        code: 'invalid_payload',
        detail: { field: 'userId' },
      });
    }
  });

  it('list_blocks rejects unknown keys; both need a signed-in user', async () => {
    const me = await db.createUser();
    expect(await failure(db, me, 'list_blocks', { all: true })).toEqual({
      code: 'invalid_payload',
      detail: { unknownKey: 'all' },
    });
    for (const fn of ['set_block', 'list_blocks']) {
      await expect(db.asAnon((q) => q(`select public.${fn}('{}'::jsonb)`))).rejects.toThrow(
        /permission denied/,
      );
    }
  });
});
