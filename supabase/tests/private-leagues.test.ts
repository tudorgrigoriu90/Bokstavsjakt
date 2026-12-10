import { randomUUID } from 'node:crypto';
import { failure } from './helpers/errors';
import { openTestDb } from './helpers/testdb';
import type { TestDb } from './helpers/testdb';

/**
 * BJ-343 · Private friend and office leagues: a Club member creates one and shares its invite code;
 * anyone may join with the code. Members see a weekly table (Monday–Sunday in the league's country)
 * of their daily challenge points. Blocks keep people apart and names pass the profanity filter.
 */
let db: TestDb;
beforeAll(async () => {
  db = await openTestDb();
});
afterAll(async () => {
  await db.close();
});
afterEach(() => db.clock.reset());

interface Row {
  rank: number;
  userId: string;
  points: number;
}
interface League {
  id: string;
  code: string;
  name: string;
  lang: string;
  week: string;
  table: Row[];
}

const club = (uid: string) =>
  db.sql(
    `insert into public.entitlements (user_id, product_id, active, source, expires_at)
     values ($1, 'club', true, 'test', '2099-01-01T00:00:00Z')`,
    [uid],
  );
async function score(uid: string, date: string, points: number, lang = 'sv') {
  await db.sql(
    `insert into daily_challenges (lang, date, letter, categories, finalized_at)
     values ($1, $2, 'B', '[]', now()) on conflict do nothing`,
    [lang, date],
  );
  await db.sql(
    `insert into daily_answers (lang, date, user_id, answers, score, result, idempotency_key)
     values ($1, $2, $3, '[]', $4, '{}', $5)`,
    [lang, date, uid, points, randomUUID()],
  );
}
const create = (uid: string, name = 'Kontoret') =>
  db.rpc<League>(uid, 'create_private_league', { name });
const join = (uid: string, code: string) => db.rpc<League>(uid, 'join_private_league', { code });
const mine = async (uid: string) =>
  (await db.rpc<{ leagues: League[] }>(uid, 'get_private_leagues', {})).leagues;
const block = (uid: string, other: string) =>
  db.sql(`insert into blocks (user_id, blocked_user_id, kind) values ($1, $2, 'block')`, [
    uid,
    other,
  ]);

describe('private leagues (BJ-343)', () => {
  it('a Club member creates a league with an invite code; others join with it (AC1)', async () => {
    const owner = await db.createUser();
    const free = await db.createUser();
    expect((await failure(db, free, 'create_private_league', { name: 'Vi' })).code).toBe(
      'club_required',
    );
    await club(owner);
    const l = await create(owner, '  Kontoret  ');
    expect(l).toMatchObject({ name: 'Kontoret', lang: 'sv' });
    expect(l.code).toMatch(/^[A-HJ-NP-Z2-9]{6}$/u);
    const joined = await join(free, l.code.toLowerCase());
    expect(joined.id).toBe(l.id);
    expect((await join(free, l.code)).id).toBe(l.id); // idempotent
    expect((await failure(db, free, 'join_private_league', { code: 'ZZZZZ9' })).code).toBe(
      'league_not_found',
    );
  });

  it('shows a weekly table of daily points, Monday to Sunday', async () => {
    db.clock.set('2027-03-10T12:00:00Z'); // Wednesday
    const [a, b, c] = await Promise.all([db.createUser(), db.createUser(), db.createUser()]);
    await club(a);
    const l = await create(a);
    await join(b, l.code);
    await join(c, l.code);
    await score(a, '2027-03-07', 99); // Sunday, last week
    await score(a, '2027-03-08', 10); // Monday
    await score(b, '2027-03-09', 30);
    await score(a, '2027-03-10', 15);
    await score(b, '2027-03-10', 1, 'ro'); // another country's challenge
    const [got] = await mine(b);
    expect(got).toMatchObject({ id: l.id, week: '2027-03-08' });
    expect(got?.table.map((r) => [r.userId, r.rank, r.points])).toEqual([
      [b, 1, 30],
      [a, 2, 25],
      [c, 3, 0],
    ]);
  });

  it('respects blocks, bans and the profanity filter (AC2)', async () => {
    const owner = await db.createUser();
    await club(owner);
    expect((await failure(db, owner, 'create_private_league', { name: 'kuk' })).code).toBe(
      'profanity',
    );
    expect((await failure(db, owner, 'create_private_league', { name: 'x' })).code).toBe(
      'invalid_payload',
    );
    const l = await create(owner);
    const blockedByOwner = await db.createUser();
    await block(owner, blockedByOwner);
    expect((await failure(db, blockedByOwner, 'join_private_league', { code: l.code })).code).toBe(
      'blocked',
    );
    const blocker = await db.createUser();
    await block(blocker, owner);
    expect((await failure(db, blocker, 'join_private_league', { code: l.code })).code).toBe(
      'blocked',
    );
    const banned = await db.createUser();
    await db.sql(`update profiles set banned_until = now() + interval '1 day' where id = $1`, [
      banned,
    ]);
    expect((await failure(db, banned, 'join_private_league', { code: l.code })).code).toBe(
      'banned',
    );
    // A block made after joining hides that member from my table.
    const late = await db.createUser();
    await join(late, l.code);
    await block(late, owner);
    const [seen] = await mine(late);
    expect(seen?.table.map((r) => r.userId)).toEqual([late]);
  });

  it('caps members per league and leagues per player', async () => {
    const owner = await db.createUser();
    await club(owner);
    const l = await create(owner);
    const others = await Promise.all(Array.from({ length: 49 }, () => db.createUser()));
    await db.sql(
      `insert into private_league_members (league_id, user_id) select $1, unnest($2::uuid[])`,
      [l.id, others],
    );
    const late = await db.createUser();
    expect((await failure(db, late, 'join_private_league', { code: l.code })).code).toBe(
      'league_full',
    );
    const busy = await db.createUser();
    await club(busy);
    for (let i = 0; i < 10; i++) await create(busy, `Liga ${i}`);
    expect((await failure(db, busy, 'create_private_league', { name: 'Liga 10' })).code).toBe(
      'league_limit',
    );
  });

  it('leaving removes me; the last one out deletes the league', async () => {
    const owner = await db.createUser();
    const friend = await db.createUser();
    await club(owner);
    const l = await create(owner);
    await join(friend, l.code);
    await db.rpc(owner, 'leave_private_league', { leagueId: l.id });
    expect(await mine(owner)).toEqual([]);
    expect((await mine(friend)).map((x) => x.id)).toEqual([l.id]);
    await db.rpc(friend, 'leave_private_league', { leagueId: l.id });
    expect(await db.sql('select id from private_leagues where id = $1', [l.id])).toEqual([]);
    expect((await failure(db, friend, 'leave_private_league', { leagueId: l.id })).code).toBe(
      'not_member',
    );
  });

  it('memberships are private, exported, and go with the account', async () => {
    const owner = await db.createUser();
    await club(owner);
    const l = await create(owner, 'Familjen');
    const stranger = await db.createUser();
    expect(await mine(stranger)).toEqual([]);
    await expect(
      db.asUser(stranger, (q) => q('select * from public.private_leagues')),
    ).rejects.toThrow(/permission denied/u);
    const exp = await db.rpc<{ privateLeagues: unknown[] }>(owner, 'export_my_data', {});
    expect(exp.privateLeagues).toEqual([
      expect.objectContaining({ name: 'Familjen', code: l.code, lang: 'sv' }),
    ]);
    await db.sql('delete from profiles where id = $1', [owner]);
    expect(await db.sql('select id from private_leagues where id = $1', [l.id])).toEqual([]);
  });
});
