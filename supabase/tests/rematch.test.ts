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

interface Snap {
  room: {
    id: string;
    state: string;
    stateVersion: number;
    currentRound: number;
    deadlineAt: string | null;
    settings: Record<string, unknown>;
  };
  players: { userId: string; scoreTotal: number; lastRoundPoints: number | null }[];
  round: unknown;
  results: unknown;
}

const T0 = Date.parse('2026-12-05T18:00:00Z');
const iso = (s: number) => new Date(T0 + s * 1000).toISOString();

/** A finished one-round game of 3 players (GAME_OVER), with scores and used letters. */
async function finishedGame() {
  db.clock.set(new Date(T0));
  const host = await db.createUser();
  const s = await db.rpc<Snap>(host, 'create_room', {
    settings: { rounds: 1, timePreset: 'snabb', reviewTimer: 10 },
  });
  const roomId = s.room.id;
  const [{ code }] = (await db.sql<{ code: string }>('select code from rooms where id = $1', [
    roomId,
  ])) as [{ code: string }];
  const guests: string[] = [];
  for (let i = 0; i < 2; i++) {
    const g = await db.createUser();
    await db.rpc(g, 'join_room', { code });
    guests.push(g);
  }
  await db.rpc(host, 'start_game', { roomId });
  // Play through on the clock: reveal 3 s, answering 60 s, grace 3 s, 8 screens × 10 s, results 15 s.
  for (const t of [3, 63, 66, ...Array.from({ length: 8 }, (_, i) => 76 + i * 10), 161]) {
    db.clock.set(new Date(T0 + t * 1000));
    await db.sql('update room_players set last_seen_at = $2 where room_id = $1', [roomId, iso(t)]);
    await db.rpc(host, 'advance_room', { roomId });
  }
  await db.sql('update room_players set score_total = 30 where room_id = $1 and user_id = $2', [
    roomId,
    guests[0],
  ]);
  const over = await db.rpc<Snap>(host, 'get_room_snapshot', { roomId });
  expect(over.room.state).toBe('GAME_OVER');
  return { host, guests, roomId, over };
}

describe('rematch', () => {
  it('GAME_OVER → LOBBY: same players and settings, scores and letters reset, one broadcast', async () => {
    const { host, guests, roomId, over } = await finishedGame();
    await db.clearBroadcasts();
    const s = await db.rpc<Snap>(host, 'rematch', { roomId });
    expect(s.room).toMatchObject({
      state: 'LOBBY',
      stateVersion: over.room.stateVersion + 1,
      currentRound: 0,
      deadlineAt: null,
      settings: over.room.settings,
    });
    expect(s.round).toBeNull();
    expect(s.results).toBeNull();
    expect(s.players.map((p) => p.userId).sort()).toEqual([host, ...guests].sort());
    expect(s.players.every((p) => p.scoreTotal === 0 && p.lastRoundPoints === null)).toBe(true);
    expect(
      await db.sql('select used_letters, game_ended_at from rooms where id = $1', [roomId]),
    ).toEqual([{ used_letters: [], game_ended_at: null }]);
    expect(
      await db.sql('select count(*)::int as n from rounds where room_id = $1', [roomId]),
    ).toEqual([{ n: 0 }]);
    const msgs = await db.broadcasts(`room:${roomId}`);
    expect(msgs.map((m) => [m.event, m.payload.stateVersion])).toEqual([
      ['state_changed', over.room.stateVersion + 1],
    ]);
    // A new game can start right away.
    expect((await db.rpc<Snap>(host, 'start_game', { roomId })).room.state).toBe('LETTER_REVEAL');
  });

  it('host only, GAME_OVER only', async () => {
    const { host, guests, roomId } = await finishedGame();
    expect((await db.rpcError(guests[0] as string, 'rematch', { roomId })).code).toBe('not_host');
    expect((await db.rpcError(await db.createUser(), 'rematch', { roomId })).code).toBe(
      'not_member',
    );
    expect((await db.rpcError(host, 'rematch', { roomId, x: 1 })).code).toBe('invalid_payload');
    await db.rpc(host, 'rematch', { roomId });
    expect((await db.rpcError(host, 'rematch', { roomId })).code).toBe('wrong_state');
  });
});
