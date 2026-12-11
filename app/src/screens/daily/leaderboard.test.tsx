import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { useSession } from '@/stores/session';
import { useSettings } from '@/stores/settings';

import { fakeSupabase, resetStores, rpcFailure } from '../../../test/utils';
import { DailyLeaderboardScreen } from './DailyLeaderboardScreen';

const ME = '00000000-0000-4000-8000-0000000000aa';
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const row = (rank: number, nickname: string, points: number, userId = id(rank)) => ({
  rank,
  userId,
  nickname,
  avatar: 'a01',
  points,
});

const TOP = Array.from({ length: 30 }, (_, i) => row(i + 1, `Spelare ${i + 1}`, 100 - i));
const MINE = row(1204, 'Kim', 62, ME);

let asked: unknown[];
function serve(board: unknown) {
  asked = [];
  fakeSupabase({
    get_daily_leaderboard: (p) => {
      asked.push(p);
      return { final: true, ...(board as object) };
    },
  });
}

beforeEach(() => {
  useSession.setState({ userId: ME });
  serve({ top: TOP, me: MINE, friends: [row(3, 'Ugglan', 98), { ...MINE }] });
});
afterEach(() => resetStores());

const NOW = () => Date.parse('2026-12-01T22:30:00Z'); // 23:30 in Stockholm

describe('DailyLeaderboardScreen', () => {
  it('asks for today (Stockholm) and lists the top with my rank pinned', async () => {
    await render(<DailyLeaderboardScreen onBack={jest.fn()} now={NOW} />);
    expect(await screen.findByLabelText('Plats 1, Spelare 1, 100 poäng')).toBeOnTheScreen();
    expect(asked).toEqual([{ date: '2026-12-01', lang: 'sv' }]);
    expect(screen.getByLabelText('Din placering: plats 1204, Kim, 62 poäng')).toBeOnTheScreen();
    expect(screen.getByRole('radio', { name: 'Sverige' })).toBeChecked();
  });

  it('marks my own row in the list and does not pin it twice', async () => {
    serve({
      top: [row(1, 'Ugglan', 80), row(2, 'Kim', 62, ME)],
      me: row(2, 'Kim', 62, ME),
      friends: [],
    });
    await render(<DailyLeaderboardScreen onBack={jest.fn()} now={NOW} />);
    expect(await screen.findByLabelText('Plats 2, Kim (du), 62 poäng')).toBeOnTheScreen();
    expect(screen.queryByLabelText(/^Din placering/)).toBeNull();
  });

  it('switches to friends, and explains when there are none', async () => {
    useSettings.setState({ friendsLeaderboard: true });
    await render(<DailyLeaderboardScreen onBack={jest.fn()} now={NOW} />);
    await fireEvent.press(await screen.findByRole('radio', { name: 'Vänner' }));
    expect(screen.getByLabelText('Plats 3, Ugglan, 98 poäng')).toBeOnTheScreen();
    expect(screen.getByLabelText('Plats 1204, Kim (du), 62 poäng')).toBeOnTheScreen();

    serve({ top: TOP, me: null, friends: [] });
    await render(<DailyLeaderboardScreen onBack={jest.fn()} now={NOW} />);
    await fireEvent.press(await screen.findByRole('radio', { name: 'Vänner' }));
    expect(
      screen.getByText('Inga vänner här än. Spela ett rum så dyker de upp.'),
    ).toBeOnTheScreen();
  });

  it('shows an empty day', async () => {
    serve({ top: [], me: null, friends: [] });
    await render(<DailyLeaderboardScreen onBack={jest.fn()} now={NOW} />);
    expect(await screen.findByText('Ingen har spelat än idag.')).toBeOnTheScreen();
  });

  it("today's board is intermediate until midnight, then final (BJ-415)", async () => {
    serve({ top: TOP, me: null, friends: [], final: false });
    await render(<DailyLeaderboardScreen onBack={jest.fn()} now={NOW} />);
    expect(
      await screen.findByText('Preliminär topplista. Slutlistan kommer vid midnatt.'),
    ).toBeOnTheScreen();
    expect(screen.getByLabelText('Plats 1, Spelare 1, 100 poäng')).toBeOnTheScreen();
  });

  it('retries after a failure and goes back', async () => {
    let fail = true;
    fakeSupabase({
      get_daily_leaderboard: () => {
        if (fail) throw rpcFailure('rate_limited');
        return { top: TOP, me: null, friends: [], final: true };
      },
    });
    const onBack = jest.fn();
    await render(<DailyLeaderboardScreen onBack={onBack} now={NOW} />);
    expect(
      await screen.findByText('Lugn i stormen! Vänta en stund och försök igen.'),
    ).toBeOnTheScreen();
    fail = false;
    await fireEvent.press(screen.getByRole('button', { name: 'Försök igen' }));
    expect(await screen.findByLabelText('Plats 1, Spelare 1, 100 poäng')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Tillbaka' }));
    expect(onBack).toHaveBeenCalled();
  });

  it("shows the game country's board (BJ-358)", async () => {
    useSettings.setState({ gameLanguage: 'ro' });
    await render(<DailyLeaderboardScreen onBack={jest.fn()} now={NOW} />);
    expect(await screen.findByLabelText('Plats 1, Spelare 1, 100 poäng')).toBeOnTheScreen();
    // 23:30 in Stockholm is already the next day in Bucharest.
    expect(asked).toEqual([{ date: '2026-12-02', lang: 'ro' }]);
    expect(screen.getByRole('radio', { name: 'Rumänien' })).toBeChecked();
  });

  it('points to Settings when the friends list is off, and is empty-but-on otherwise (BJ-349)', async () => {
    serve({ top: TOP, me: MINE, friends: [] });
    await render(<DailyLeaderboardScreen onBack={jest.fn()} now={NOW} />);
    await screen.findByLabelText('Plats 1, Spelare 1, 100 poäng');
    await fireEvent.press(screen.getByRole('radio', { name: 'Vänner' }));
    expect(screen.getByText(/Slå på Vänlista i dagens utmaning/)).toBeOnTheScreen();
    await act(() => useSettings.setState({ friendsLeaderboard: true }));
    expect(
      screen.getByText('Inga vänner här än. Spela ett rum så dyker de upp.'),
    ).toBeOnTheScreen();
  });
});
