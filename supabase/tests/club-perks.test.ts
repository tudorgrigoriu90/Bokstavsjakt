import { randomUUID } from 'node:crypto';
import { failure } from './helpers/errors';
import { openTestDb } from './helpers/testdb';
import type { TestDb } from './helpers/testdb';

/**
 * BJ-344 · Club perks: two streak shields a month that cover missed daily challenge days on their
 * own, extended stats, and a December "Wrapped" of the member's own year (no other player's
 * answers or nicknames).
 */
let db: TestDb;
beforeAll(async () => {
  db = await openTestDb();
});
afterAll(async () => {
  await db.close();
});
afterEach(() => db.clock.reset());

const club = (uid: string, expiresAt = '2099-01-01T00:00:00Z') =>
  db.sql(
    `insert into public.entitlements (user_id, product_id, active, source, expires_at)
     values ($1, 'club', true, 'test', $2)`,
    [uid, expiresAt],
  );
/** Plays the daily challenge of `date` (frozen score and rank), as the daily job would leave it. */
async function play(uid: string, date: string, score = 10, rank = 3, lang = 'sv') {
  await db.sql(
    `insert into daily_challenges (lang, date, letter, categories, finalized_at)
     values ($1, $2, 'B', '[]', now()) on conflict do nothing`,
    [lang, date],
  );
  await db.sql(
    `insert into daily_answers (lang, date, user_id, answers, score, result, idempotency_key)
     values ($1, $2, $3, '[]', $4, jsonb_build_object('rank', $5::int, 'total', $4::int), $6)`,
    [lang, date, uid, score, rank, randomUUID()],
  );
}
const streak = async (uid: string) =>
  (await db.sql<{ s: number }>(`select bj.daily_streak($1, 'sv') as s`, [uid]))[0]?.s;

describe('streak shields (BJ-344 AC1)', () => {
  it('a missed day uses a shield and the streak goes on; free players lose it', async () => {
    const member = await db.createUser();
    const free = await db.createUser();
    await club(member);
    for (const u of [member, free]) {
      await play(u, '2027-03-01');
      await play(u, '2027-03-02');
      await play(u, '2027-03-04'); // 3 March missed
    }
    db.clock.set('2027-03-04T12:00:00Z');
    expect(await streak(member)).toBe(3);
    expect(await streak(free)).toBe(1);
    const exp = await db.rpc<{ streakShields: unknown[] }>(member, 'export_my_data', {});
    expect(exp.streakShields).toEqual([{ lang: 'sv', date: '2027-03-03' }]);
  });

  it('two shields a month: a third missed day in the month breaks the streak', async () => {
    const me = await db.createUser();
    await club(me);
    await play(me, '2027-04-01');
    await play(me, '2027-04-03'); // shield 1 (2 April)
    await play(me, '2027-04-05'); // shield 2 (4 April)
    db.clock.set('2027-04-05T12:00:00Z');
    expect(await streak(me)).toBe(3);
    await play(me, '2027-04-07'); // 6 April: no shield left in April
    db.clock.set('2027-04-07T12:00:00Z');
    expect(await streak(me)).toBe(1);
    // A new month brings two new shields.
    await play(me, '2027-04-30');
    await play(me, '2027-05-02'); // 1 May
    db.clock.set('2027-05-02T12:00:00Z');
    expect(await streak(me)).toBe(2);
  });

  it('a streak waiting for today stays alive while a shield can still cover yesterday', async () => {
    const me = await db.createUser();
    await club(me);
    await play(me, '2027-06-01');
    await play(me, '2027-06-02');
    db.clock.set('2027-06-04T10:00:00Z'); // 3 June missed, 4 June not played yet
    expect(await streak(me)).toBe(2);
    db.clock.set('2027-06-06T10:00:00Z'); // three days missed: too many for one month
    expect(await streak(me)).toBe(0);
    const stats = await db.rpc<{ shieldsLeft: number }>(me, 'get_my_stats', {});
    expect(stats.shieldsLeft).toBe(2);
  });
});

describe('extended stats (BJ-344)', () => {
  it('Club members get the extended stats too', async () => {
    const me = await db.createUser();
    expect((await failure(db, me, 'get_extended_stats', {})).code).toBe('pro_required');
    await club(me);
    await db.rpc(me, 'get_extended_stats', {});
  });
});

interface Wrapped {
  year: number;
  daysPlayed: number;
  dailyPoints: number;
  bestDailyRank: number | null;
  longestStreak: number;
  shieldsUsed: number;
  bestLeague: string | null;
  rareAnswers: { text: string; category: string; letter: string }[];
}

describe('Wrapped (BJ-344 AC2)', () => {
  it('sums the member’s own year from server data, in December and January only', async () => {
    const me = await db.createUser();
    const other = await db.createUser();
    await club(me);
    await play(me, '2026-12-31', 99, 1); // last year
    await play(me, '2027-02-10', 20, 8);
    await play(me, '2027-02-11', 30, 2);
    await play(me, '2027-02-13', 15, 5); // shield on 12 Feb
    await play(me, '2027-02-20', 5, 40, 'ro');
    await play(other, '2027-02-10', 50, 1);
    await db.sql(
      `insert into league_history (user_id, lang, season, tier, points, rank, outcome)
       values ($1, 'sv', '2027-02-01', 3, 65, 1, 'promoted'), ($1, 'sv', '2027-03-01', 4, 0, 2, 'stayed')`,
      [me],
    );
    await db.sql(
      `insert into player_rare_answers
         (user_id, category_id, normalized, display_text, category_name, letter, played_at)
       values ($1, 'natur.fagel', 'blåhake', 'Blåhake', 'Fågel', 'B', '2027-05-01'),
              ($1, 'klassiker.stad', 'boden', 'Boden', 'Stad', 'B', '2026-05-01'),
              ($2, 'natur.djur', 'bäver', 'Bäver', 'Djur', 'B', '2027-05-01')`,
      [me, other],
    );
    db.clock.set('2027-11-30T12:00:00Z');
    expect((await failure(db, me, 'get_wrapped', {})).code).toBe('wrong_state');
    db.clock.set('2027-12-05T12:00:00Z');
    const w = await db.rpc<Wrapped>(me, 'get_wrapped', {});
    expect(w).toEqual({
      year: 2027,
      daysPlayed: 4,
      dailyPoints: 70,
      bestDailyRank: 2,
      longestStreak: 3, // 10, 11 and 13 Feb (a shield covers the 12th)
      shieldsUsed: 1,
      bestLeague: 'platinum',
      rareAnswers: [{ text: 'Blåhake', category: 'Fågel', letter: 'B' }],
    });
    db.clock.set('2028-01-20T12:00:00Z'); // still last year's Wrapped in January
    expect((await db.rpc<Wrapped>(me, 'get_wrapped', {})).year).toBe(2027);
    const free = await db.createUser();
    expect((await failure(db, free, 'get_wrapped', {})).code).toBe('club_required');
  });
});
