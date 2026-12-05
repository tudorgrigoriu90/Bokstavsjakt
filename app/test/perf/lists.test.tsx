/**
 * Performance guard (BJ-322, NFR-PERF-3): with a full 50-player room, every per-player list is
 * virtualised. It mounts only a first window of rows, never all 50. Answering has no per-player
 * UI, so its tree does not grow with the room. 60 fps and cold start are profiled on a device
 * (docs/QA-CHECKLIST.md §10).
 */
import type { RoomSnapshot } from '@bokstavsjakt/protocol';
import { act, render, screen } from '@testing-library/react-native';

import { initRoom } from '@/realtime/roomReducer';
import { LobbyScreen } from '@/screens/lobby/LobbyScreen';
import { RoundScreen } from '@/screens/round/RoundScreen';
import type { RoundResult } from '@/screens/round/results';
import { useAnswers } from '@/stores/answers';
import { useGameHistory } from '@/stores/gameHistory';
import { useRoom } from '@/stores/room';

import { BASE_SNAPSHOT, ME, stateSnapshot, testPlayer } from '../room';
import { fakeSupabase, resetStores } from '../utils';

const NOW = Date.parse('2026-12-01T18:00:00.000Z');
const FULL = 50;

const name = (i: number) => `Spelare ${String(i + 1).padStart(2, '0')}`;
const idOf = (i: number) =>
  i === 0 ? ME : `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`;

function players(n: number): RoomSnapshot['players'] {
  return Array.from({ length: n }, (_, i) => ({
    ...testPlayer(idOf(i), name(i)),
    isHost: i === 0,
  }));
}

function result(n: number): RoundResult {
  return {
    roundNumber: 1,
    letter: 'K',
    players: Array.from({ length: n }, (_, i) => ({
      userId: idOf(i),
      points: 100 - i,
      total: 100 - i,
      rank: i + 1,
      prevRank: null,
    })),
    categories: [],
  };
}

function room(state: RoomSnapshot['room']['state'], n: number): RoomSnapshot {
  return stateSnapshot(state, {
    players: players(n),
    round: state === 'LOBBY' ? null : {},
    results: state === 'ROUND_RESULTS' || state === 'GAME_OVER' ? [result(n)] : null,
    me: { isHost: true },
    room: { settings: { ...BASE_SNAPSHOT.room.settings, maxPlayers: FULL }, hostIsPro: true },
  });
}

/** How many of the room's players have a row (their name) on screen. */
function rowsShown(n: number): number {
  return Array.from({ length: n }, (_, i) => name(i)).filter(
    (nick) => screen.queryAllByText(nick, { exact: false }).length > 0,
  ).length;
}

function nodeCount(): number {
  const count = (node: unknown): number => {
    if (!node || typeof node !== 'object') return 0;
    const children = (node as { children?: unknown[] | null }).children ?? [];
    return 1 + children.reduce<number>((sum, child) => sum + count(child), 0);
  };
  const json = screen.toJSON() as unknown;
  return Array.isArray(json) ? json.reduce<number>((s, j) => s + count(j), 0) : count(json);
}

beforeEach(() => {
  jest.useFakeTimers({ now: NOW });
});
afterEach(() => {
  jest.useRealTimers();
  useRoom.getState().leave();
  useAnswers.getState().reset();
  useGameHistory.getState().reset();
  resetStores();
});

describe('virtualised player lists with 50 players (BJ-322)', () => {
  it('the lobby mounts a first window of player rows, not all 50', async () => {
    fakeSupabase({});
    await render(<LobbyScreen data={initRoom(room('LOBBY', FULL), NOW)} />);
    expect(screen.getByTestId('player-list')).toBeOnTheScreen();
    const shown = rowsShown(FULL);
    expect(shown).toBeGreaterThan(0);
    expect(shown).toBeLessThan(FULL);
  });

  it.each([
    ['ROUND_RESULTS', 'results-list'],
    ['GAME_OVER', 'leaderboard'],
  ] as const)('%s mounts a first window of the 50 result rows', async (state, list) => {
    fakeSupabase({});
    await render(<RoundScreen data={initRoom(room(state, FULL), NOW)} />);
    expect(screen.getByTestId(list)).toBeOnTheScreen();
    const shown = rowsShown(FULL);
    expect(shown).toBeGreaterThan(0);
    expect(shown).toBeLessThan(FULL);
  });

  it('validation mounts a first window of 50 answer groups', async () => {
    const groups = Array.from({ length: FULL }, (_, i) => ({
      key: `ord${i}`,
      display: `Ord ${String(i + 1).padStart(2, '0')}`,
      userIds: [idOf(i)],
      knownWord: true,
      autoInvalid: null,
      outcome: null,
    }));
    fakeSupabase({ get_review: () => ({ categoryIndex: 0, groups }) });
    await render(<RoundScreen data={initRoom(room('VALIDATING', FULL), NOW)} />);
    await act(async () => undefined);
    expect(screen.getByTestId('review-list')).toBeOnTheScreen();
    const shown = groups.filter((g) => screen.queryAllByText(g.display).length > 0).length;
    expect(shown).toBeGreaterThan(0);
    expect(shown).toBeLessThan(FULL);
  });

  it('answering renders the same tree for 2 and 50 players', async () => {
    fakeSupabase({});
    const { unmount } = await render(<RoundScreen data={initRoom(room('ANSWERING', 2), NOW)} />);
    const small = nodeCount();
    await unmount();
    await render(<RoundScreen data={initRoom(room('ANSWERING', FULL), NOW)} />);
    expect(nodeCount()).toBe(small);
  });
});
