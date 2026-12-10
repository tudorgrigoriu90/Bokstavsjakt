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
afterEach(() => {
  db.clock.reset();
});

interface Stats {
  gamesPlayed: number;
  wins: number;
  averageRoundPoints: number;
  bestRound: number;
  mostUsedLetter: string | null;
  dailyStreak: number;
}

/**
 * Builds a finished game directly in the tables: `rounds` is a list of [letter, points per
 * player] (null = not a participant of that round), then moves the room to GAME_OVER.
 */
async function game(players: string[], rounds: [string, (number | null)[]][]) {
  const host = players[0] ?? '';
  const s = await db.rpc<{ room: { id: string; code: string } }>(host, 'create_room', {
    settings: {},
  });
  const roomId = s.room.id;
  for (const p of players.slice(1)) await db.rpc(p, 'join_room', { code: s.room.code });
  const totals = players.map(() => 0);
  for (const [n, [letter, points]] of rounds.entries()) {
    const roundId = randomUUID();
    const participants = players.filter((_, i) => points[i] !== null);
    await db.sql(
      `insert into rounds (id, room_id, number, letter, categories, participants, state)
       values ($1, $2, $3, $4, '[]', $5, 'DONE')`,
      [roundId, roomId, n + 1, letter, participants],
    );
    for (const [i, p] of players.entries()) {
      const pts = points[i];
      if (pts === null || pts === undefined) continue;
      totals[i] = (totals[i] ?? 0) + pts;
      await db.sql(
        `insert into answers (round_id, user_id, category_index, text, display_text, normalized, points)
         values ($1, $2, 0, 'x', 'x', 'x', $3)`,
        [roundId, p, pts],
      );
    }
  }
  for (const [i, p] of players.entries()) {
    await db.sql('update room_players set score_total = $3 where room_id = $1 and user_id = $2', [
      roomId,
      p,
      totals[i],
    ]);
  }
  await db.sql(
    `update rooms set state = 'GAME_OVER', current_round = $2, game_ended_at = now() where id = $1`,
    [roomId, rounds.length],
  );
  return roomId;
}
const stats = (uid: string) => db.rpc<Stats>(uid, 'get_my_stats', {});

describe('stats at game end (BJ-270)', () => {
  it('a new player has empty stats', async () => {
    const uid = await db.createUser();
    expect(await stats(uid)).toEqual({
      gamesPlayed: 0,
      wins: 0,
      averageRoundPoints: 0,
      bestRound: 0,
      mostUsedLetter: null,
      dailyStreak: 0,
      shieldsLeft: null, // no Club (BJ-344)
    });
  });

  it('counts games, wins (shared first counts), rounds, points, best round and letters', async () => {
    const [a, b, c] = [await db.createUser(), await db.createUser(), await db.createUser()];
    await game(
      [a, b, c],
      [
        ['K', [20, 10, 30]],
        ['M', [15, 25, 5]],
        ['K', [10, 10, null]], // c sat this round out
      ],
    );
    // Totals: a 45, b 45, c 35 → a and b share first place.
    expect(await stats(a)).toMatchObject({
      gamesPlayed: 1,
      wins: 1,
      averageRoundPoints: 15,
      bestRound: 20,
      mostUsedLetter: 'K',
    });
    expect(await stats(b)).toMatchObject({ wins: 1, bestRound: 25, averageRoundPoints: 15 });
    expect(await stats(c)).toMatchObject({
      gamesPlayed: 1,
      wins: 0,
      bestRound: 30,
      averageRoundPoints: 17.5,
    });
    await game(
      [c, a],
      [
        ['Ö', [10, 0]],
        ['Ö', [7, 0]],
        ['Ö', [3, 1]],
      ],
    );
    expect(await stats(a)).toMatchObject({
      gamesPlayed: 2,
      wins: 1,
      averageRoundPoints: 7.7, // 46 points / 6 rounds, one decimal
      bestRound: 20,
    });
    expect(await stats(c)).toMatchObject({ gamesPlayed: 2, wins: 1, mostUsedLetter: 'Ö' });
  });

  it('is idempotent per game and survives the deletion of game content', async () => {
    const [a, b] = [await db.createUser(), await db.createUser()];
    const roomId = await game([a, b], [['S', [10, 5]]]);
    // Re-entering GAME_OVER for the same game (e.g. a replayed transition) counts nothing twice.
    await db.sql(`update rooms set state = 'ROUND_RESULTS' where id = $1`, [roomId]);
    await db.sql(`update rooms set state = 'GAME_OVER' where id = $1`, [roomId]);
    expect(await stats(a)).toMatchObject({ gamesPlayed: 1, wins: 1 });
    await db.sql('delete from rooms where id = $1', [roomId]);
    expect(await stats(a)).toMatchObject({ gamesPlayed: 1, wins: 1, bestRound: 10 });
  });

  it('a rematch is a new game', async () => {
    const [a, b] = [await db.createUser(), await db.createUser()];
    const roomId = await game([a, b], [['S', [10, 5]]]);
    await db.rpc(a, 'rematch', { roomId });
    await db.sql(
      `insert into rounds (id, room_id, number, letter, categories, participants, state)
       values (gen_random_uuid(), $1, 1, 'T', '[]', $2, 'DONE')`,
      [roomId, [a, b]],
    );
    db.clock.advance(60);
    await db.sql(`update rooms set state = 'GAME_OVER', game_ended_at = $2 where id = $1`, [
      roomId,
      new Date(Date.now() + 60_000),
    ]);
    expect(await stats(b)).toMatchObject({ gamesPlayed: 2 });
  });

  it('stats are private, deleted with the account; unknown keys are rejected', async () => {
    const a = await db.createUser();
    await expect(db.asUser(a, (q) => q('select * from player_stats'))).rejects.toThrow(
      /permission denied/,
    );
    expect(await failure(db, a, 'get_my_stats', { userId: a })).toEqual({
      code: 'invalid_payload',
      detail: { unknownKey: 'userId' },
    });
    const [b] = [await db.createUser()];
    await game([a, b], [['S', [1, 2]]]);
    await db.sql('delete from auth.users where id = $1', [a]);
    expect(await db.sql('select 1 from player_stats where user_id = $1', [a])).toEqual([]);
  });
});
