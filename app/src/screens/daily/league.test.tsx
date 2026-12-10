import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import { useEntitlements } from '@/stores/entitlements';
import { useSession } from '@/stores/session';

import { fakeSupabase, resetStores, rpcFailure } from '../../../test/utils';
import { DailyLeaderboardScreen } from './DailyLeaderboardScreen';
import { LeagueScreen } from './LeagueScreen';

const ME = '00000000-0000-4000-8000-0000000000aa';
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const row = (rank: number, nickname: string, points: number, userId = id(rank)) => ({
  rank,
  userId,
  nickname,
  avatar: 'a01',
  points,
});
const LEAGUE = {
  season: '2026-12',
  endsAt: '2026-12-31T23:00:00.000Z',
  tier: 'silver',
  table: [row(1, 'Ugglan', 120), row(2, 'Kim', 95, ME), row(3, 'Räven', 40)],
  me: row(2, 'Kim', 95, ME),
  promote: 1,
  relegate: 0,
  last: { season: '2026-11', tier: 'bronze', outcome: 'promoted' },
};

let asked: unknown[];
function serve(league: unknown) {
  asked = [];
  fakeSupabase({
    get_league: (p) => {
      asked.push(p);
      return league;
    },
    get_daily_leaderboard: () => ({ top: [], me: null, friends: [] }),
  });
}

beforeEach(() => {
  useSession.setState({ userId: ME });
  serve(LEAGUE);
});
afterEach(() => resetStores());

describe('LeagueScreen (BJ-342)', () => {
  it('shows my tier, the season end, the rules and the table with me marked', async () => {
    await render(<LeagueScreen onBack={jest.fn()} />);
    expect(await screen.findByText('Silverligan')).toBeOnTheScreen();
    expect(asked).toEqual([{ lang: 'sv' }]);
    expect(screen.getByText('Säsongen slutar 31/12.')).toBeOnTheScreen();
    expect(screen.getByText('Topp 1 går upp en liga när säsongen slutar.')).toBeOnTheScreen();
    expect(screen.getByText('Förra säsongen: du gick upp från Bronsligan.')).toBeOnTheScreen();
    expect(screen.getByLabelText('Plats 2, Kim (du), 95 poäng')).toBeOnTheScreen();
    expect(screen.queryByLabelText(/^Din placering/)).toBeNull();
  });

  it('says how many go down and pins my rank outside the table', async () => {
    serve({
      ...LEAGUE,
      tier: 'diamond',
      table: [row(1, 'Ugglan', 120)],
      me: row(57, 'Kim', 3, ME),
      promote: 0,
      relegate: 11,
      last: null,
    });
    await render(<LeagueScreen onBack={jest.fn()} />);
    expect(await screen.findByText('Diamantligan')).toBeOnTheScreen();
    expect(screen.getByText('De sista 11 går ner en liga när säsongen slutar.')).toBeOnTheScreen();
    expect(screen.queryByText(/går upp en liga/)).toBeNull();
    expect(screen.queryByText(/Förra säsongen/)).toBeNull();
    expect(screen.getByLabelText('Din placering: plats 57, Kim, 3 poäng')).toBeOnTheScreen();
  });

  it('shows an error with a retry', async () => {
    fakeSupabase({
      get_league: () => {
        throw rpcFailure('club_required');
      },
    });
    await render(<LeagueScreen onBack={jest.fn()} />);
    expect(await screen.findByText('Ligorna ingår i Kubi Club.')).toBeOnTheScreen();
    serve(LEAGUE);
    await fireEvent.press(screen.getByRole('button', { name: 'Försök igen' }));
    expect(await screen.findByText('Silverligan')).toBeOnTheScreen();
  });

  it('the daily leaderboard links to the league for Club members only (AC2)', async () => {
    const push = jest.spyOn(router, 'push').mockImplementation(() => undefined);
    await render(<DailyLeaderboardScreen onBack={jest.fn()} />);
    expect(screen.queryByRole('button', { name: 'Min liga' })).toBeNull();
    useEntitlements.setState({ club: true, clubExpiresAt: '2027-01-01T00:00:00.000Z' });
    await fireEvent.press(await screen.findByRole('button', { name: 'Min liga' }));
    expect(push).toHaveBeenCalledWith('/daily/league');
  });
});
