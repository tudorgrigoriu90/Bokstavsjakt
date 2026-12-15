import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { AccessibilityInfo } from 'react-native';

import { useToasts } from '@/components/Toast';
import { useGameHistory } from '@/stores/gameHistory';
import { PROGRESS_DEFAULTS, useProgress } from '@/stores/progress';
import { useRoom } from '@/stores/room';

import { fakeSupabase, resetStores, rpcFailure } from '../../../test/utils';
import { ME, NEWCOMER, OTHER, ROOM_ID, stateSnapshot, testPlayer } from '../../../test/room';
import { GameOver } from './GameOver';
import { answersOf, type RoundResult } from './results';

jest.mock('expo-router', () => ({ router: { replace: jest.fn() } }));

const GHOST = '11111111-2222-4333-8444-555555555555';

function final(
  placements: RoundResult['players'],
  over: { isHost?: boolean } = {},
): ReturnType<typeof stateSnapshot> {
  const base = stateSnapshot('GAME_OVER');
  return stateSnapshot('GAME_OVER', {
    me: { isHost: over.isHost ?? true },
    players: [...base.players, testPlayer(NEWCOMER, 'Kim'), testPlayer(GHOST, 'Robin')],
    results: [{ roundNumber: 5, letter: 'K', players: placements, categories: [] }],
  });
}

const p = (userId: string, rank: number, total: number) => ({
  userId,
  points: 10,
  total,
  rank,
  prevRank: rank,
});

const FOUR = [p(OTHER, 1, 312), p(ME, 2, 298), p(NEWCOMER, 3, 270), p(GHOST, 4, 255)];

afterEach(() => {
  useRoom.getState().leave();
  useGameHistory.getState().reset();
  useToasts.setState({ current: null });
  jest.mocked(router.replace).mockClear();
  resetStores();
});

describe('GameOver (BJ-191)', () => {
  it('shows the podium, the winner and the full leaderboard', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    useProgress.setState(PROGRESS_DEFAULTS);
    await render(<GameOver snapshot={final(FOUR)} />);
    // BJ-481: a finished room game counts once.
    expect(useProgress.getState().gamesFinished).toBe(1);
    expect(screen.getByRole('header', { name: 'Slutresultat' })).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Saga#2 vann!' })).toBeOnTheScreen();
    expect(announce).toHaveBeenCalledWith('Saga#2 vann!');
    expect(screen.getByLabelText('Pallen: etta Saga#2, tvåa Saga, trea Kim')).toBeOnTheScreen();
    expect(within(screen.getByTestId('podium-1')).getByText('312 p')).toBeOnTheScreen();
    expect(screen.getByLabelText('Plats 4, Robin, 255 poäng')).toBeOnTheScreen();
    expect(screen.getByLabelText('Plats 2, Saga (du), 298 poäng')).toBeOnTheScreen();
    expect(screen.getByTestId('ornament-flower', { includeHiddenElements: true })).toBeTruthy();
  });

  it('reports another player from the leaderboard with their answers as snapshot (BJ-231)', async () => {
    const fake = fakeSupabase({ report_player: () => ({ ok: true }) });
    const snap = final(FOUR);
    const result = snap.results?.[0];
    if (!result) throw new Error('no result');
    result.categories = [
      {
        index: 0,
        name: 'Stad',
        answers: [
          {
            userId: NEWCOMER,
            text: 'Kiruna',
            valid: true,
            points: 10,
            reason: null,
            reports: 0,
            hostOverride: null,
          },
        ],
      },
      { index: 1, name: 'Land', answers: [] },
    ];
    await render(<GameOver snapshot={snap} />);
    // Not for yourself, nor for a player who already left (no nickname to show).
    expect(screen.queryByRole('button', { name: 'Rapportera Saga' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Rapportera Tidigare/ })).toBeNull();
    // The podium stays free of purchase prompts (FR-124).
    expect(screen.queryByText(/Pro|Butik|Köp/)).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: 'Rapportera Kim' }));
    const sheet = within(screen.getByTestId('report-sheet'));
    await fireEvent.press(sheet.getByRole('radio', { name: 'Svar' }));
    await fireEvent.press(sheet.getByRole('button', { name: 'Skicka' }));
    expect(fake.rpc).toHaveBeenCalledWith('report_player', {
      p: {
        targetId: NEWCOMER,
        roomId: ROOM_ID,
        reason: 'answers',
        snapshot: 'nickname: Kim\nanswers: Stad: Kiruna | Land: –',
      },
    });
    expect(screen.queryByTestId('report-sheet')).toBeNull();
    expect(answersOf(null, NEWCOMER)).toEqual([]);
  });

  it('ties share a step; two players show two steps', async () => {
    await render(
      <GameOver snapshot={final([p(OTHER, 1, 50), p(ME, 1, 50), p(NEWCOMER, 3, 20)])} />,
    );
    expect(screen.getByRole('header', { name: 'Delad seger!' })).toBeOnTheScreen();
    expect(screen.queryByTestId('podium-2')).toBeNull();
    expect(within(screen.getByTestId('podium-1')).getAllByText(/Saga/)).toHaveLength(2);
    expect(
      screen.getByLabelText('Pallen: etta Saga#2 och Saga, tvåa –, trea Kim'),
    ).toBeOnTheScreen();

    await render(<GameOver snapshot={final([p(ME, 1, 50), p(OTHER, 2, 40)])} />);
    expect(screen.getByRole('header', { name: 'Du vann! Snyggt!' })).toBeOnTheScreen();
    expect(screen.queryByTestId('podium-3')).toBeNull();
  });

  it('host: Spela igen sends rematch and follows the lobby snapshot', async () => {
    let fail = true;
    const lobby = stateSnapshot('LOBBY', { round: null, room: { stateVersion: 40 } });
    const fake = fakeSupabase({
      rematch: () => {
        if (fail) throw rpcFailure('not_host');
        return lobby;
      },
    });
    await render(<GameOver snapshot={final(FOUR)} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Spela igen' }));
    expect(useToasts.getState().current?.text).toBe('Bara värden kan göra det.');
    fail = false;
    await fireEvent.press(screen.getByRole('button', { name: 'Spela igen' }));
    expect(fake.rpc).toHaveBeenLastCalledWith('rematch', { p: { roomId: ROOM_ID } });
    expect(useRoom.getState().data?.snapshot.room.state).toBe('LOBBY');
  });

  it('guests wait for the host', async () => {
    await render(<GameOver snapshot={final(FOUR, { isHost: false })} />);
    expect(screen.queryByRole('button', { name: 'Spela igen' })).toBeNull();
    expect(screen.getByText('Väntar på att Saga startar en ny match…')).toBeOnTheScreen();
  });

  it('Lämna leaves the room (even when the call fails) and goes home', async () => {
    const fake = fakeSupabase({
      leave_room: () => {
        throw rpcFailure('network');
      },
    });
    useRoom.getState().receiveSnapshot(final(FOUR));
    await render(<GameOver snapshot={final(FOUR)} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Lämna' }));
    expect(fake.rpc).toHaveBeenCalledWith('leave_room', { p: { roomId: ROOM_ID } });
    expect(useRoom.getState().data).toBeNull();
    expect(router.replace).toHaveBeenCalledWith('/');
  });

  it('shows round by round from the rounds seen this game', async () => {
    await render(<GameOver snapshot={final(FOUR)} />);
    await fireEvent.press(screen.getByRole('link', { name: 'Visa omgång för omgång' }));
    expect(
      within(screen.getByTestId('rounds-sheet')).getByText(
        'Omgångarna visas för de omgångar du var med i.',
      ),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Stäng' }));
    await act(async () => {
      useGameHistory.getState().record(ROOM_ID, {
        roundNumber: 1,
        letter: 'A',
        players: [p(ME, 2, 30)],
        categories: [],
      });
      useGameHistory.getState().record(ROOM_ID, {
        roundNumber: 2,
        letter: 'B',
        players: [p(OTHER, 1, 30)],
        categories: [],
      });
    });
    await fireEvent.press(screen.getByRole('link', { name: 'Visa omgång för omgång' }));
    expect(screen.getByText('Omgång 1 · A · +10 p · plats 2')).toBeOnTheScreen();
    expect(screen.getByText('Omgång 2 · B · +0 p · plats –')).toBeOnTheScreen();
  });

  it('has no purchase prompt or store link (FR-124)', async () => {
    await render(<GameOver snapshot={final(FOUR)} share={null} />);
    expect(screen.queryByText(/Pro|Butik|Köp|Läs mer/)).toBeNull();
    expect(screen.queryByRole('link', { name: /Pro|Butik/ })).toBeNull();
  });

  it('copes without results', async () => {
    await render(<GameOver snapshot={stateSnapshot('GAME_OVER', { results: null })} />);
    expect(screen.getByRole('header', { name: 'Slutresultat' })).toBeOnTheScreen();
  });
});

describe('useGameHistory', () => {
  it('keeps one result per round and restarts on a new game or room', () => {
    const h = useGameHistory.getState();
    const r = (n: number) => ({ roundNumber: n, letter: 'A', players: [], categories: [] });
    h.record(ROOM_ID, r(1));
    h.record(ROOM_ID, r(2));
    h.record(ROOM_ID, r(2));
    expect(useGameHistory.getState().rounds.map((x) => x.roundNumber)).toEqual([1, 2]);
    h.record(ROOM_ID, r(1));
    expect(useGameHistory.getState().rounds.map((x) => x.roundNumber)).toEqual([1]);
    h.record(OTHER, r(3));
    expect(useGameHistory.getState()).toMatchObject({ roomId: OTHER, rounds: [r(3)] });
  });
});

describe('add as friend on the podium (BJ-454)', () => {
  const none = { friends: [], incoming: [], outgoing: [], suggestions: [] };
  const person = (userId: string, nickname: string) => ({ userId, nickname, avatar: 'a01' });
  const AT = '2026-12-10T12:00:00.000Z';

  it('offers the players who are not friends yet and sends a request', async () => {
    const fake = fakeSupabase({
      get_friends: () => ({ ...none, friends: [{ ...person(OTHER, 'Saga'), since: AT }] }),
      send_friend_request: () => ({ status: 'pending' }),
    });
    await render(<GameOver snapshot={final(FOUR)} />);
    expect(await screen.findByRole('header', { name: 'Bli vänner?' })).toBeOnTheScreen();
    expect(screen.queryByLabelText('Lägg till Saga#2 som vän')).toBeNull();
    expect(screen.queryByLabelText('Lägg till Saga (du) som vän')).toBeNull();
    await fireEvent.press(screen.getByLabelText('Lägg till Kim som vän'));
    expect(fake.rpc).toHaveBeenCalledWith('send_friend_request', { p: { userId: NEWCOMER } });
    expect(await screen.findByText('Förfrågan skickad')).toBeOnTheScreen();
    expect(screen.getByLabelText('Lägg till Robin som vän')).toBeOnTheScreen();
  });

  it('a request they sent me becomes a friendship, and errors are shown', async () => {
    fakeSupabase({
      get_friends: () => ({ ...none, incoming: [{ ...person(GHOST, 'Robin'), createdAt: AT }] }),
      send_friend_request: (p: unknown) => {
        if ((p as { userId: string }).userId === NEWCOMER) throw rpcFailure('friend_not_allowed');
        return { status: 'accepted' };
      },
    });
    await render(<GameOver snapshot={final(FOUR)} />);
    await fireEvent.press(await screen.findByLabelText('Lägg till Robin som vän'));
    expect(await screen.findByText('Ni är vänner')).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText('Lägg till Kim som vän'));
    expect(useToasts.getState().current?.text).toBe('Det går inte att bli vän med den spelaren.');
  });

  it('hidden when everyone is a friend already or the list cannot be read', async () => {
    const all = [OTHER, NEWCOMER, GHOST].map((id) => ({ ...person(id, 'x'), since: AT }));
    fakeSupabase({ get_friends: () => ({ ...none, friends: all }) });
    await render(<GameOver snapshot={final(FOUR)} />);
    await act(async () => undefined);
    expect(screen.queryByRole('header', { name: 'Bli vänner?' })).toBeNull();
    fakeSupabase({
      get_friends: () => {
        throw rpcFailure('rate_limited');
      },
    });
    await render(<GameOver snapshot={final(FOUR)} />);
    await act(async () => undefined);
    expect(screen.queryByRole('header', { name: 'Bli vänner?' })).toBeNull();
  });
});
