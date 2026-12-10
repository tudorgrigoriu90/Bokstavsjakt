import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { router } from 'expo-router';

import { useEntitlements } from '@/stores/entitlements';
import { useAppVersion } from '@/version/appVersion';
import { useSession } from '@/stores/session';

import { fakeSupabase, resetStores, rpcFailure } from '../../../test/utils';
import { DailyLeaderboardScreen } from './DailyLeaderboardScreen';
import { PrivateLeaguesScreen } from './PrivateLeaguesScreen';

const ME = '00000000-0000-4000-8000-0000000000aa';
const FRIEND = '00000000-0000-4000-8000-0000000000bb';
const row = (rank: number, nickname: string, points: number, userId: string) => ({
  rank,
  userId,
  nickname,
  avatar: 'a01',
  points,
});
const OFFICE = {
  id: '00000000-0000-4000-8000-00000000000c',
  code: 'ABC234',
  name: 'Kontoret',
  lang: 'sv',
  week: '2027-03-08',
  table: [row(1, 'Ugglan', 30, FRIEND), row(2, 'Kim', 25, ME)],
};

let calls: [string, unknown][];
function serve(leagues: unknown[], extra: Record<string, (p: unknown) => unknown> = {}) {
  calls = [];
  const log =
    (name: string, fn: (p: unknown) => unknown) =>
    (p: unknown): unknown => {
      calls.push([name, p]);
      return fn(p);
    };
  fakeSupabase({
    get_private_leagues: log('get_private_leagues', () => ({ leagues })),
    join_private_league: log('join_private_league', () => OFFICE),
    create_private_league: log('create_private_league', () => ({ ...OFFICE, name: 'Familjen' })),
    leave_private_league: log('leave_private_league', () => ({ ok: true })),
    get_daily_leaderboard: () => ({ top: [], me: null, friends: [], final: true }),
    ...extra,
  });
}

beforeEach(() => {
  useSession.setState({ userId: ME });
  useEntitlements.setState({ club: false, clubExpiresAt: null });
  serve([OFFICE]);
});
afterEach(() => resetStores());

describe('PrivateLeaguesScreen (BJ-343)', () => {
  it('lists my leagues with their invite code and this week’s table', async () => {
    await render(<PrivateLeaguesScreen onBack={jest.fn()} />);
    const card = await screen.findByTestId(`league-${OFFICE.id}`);
    expect(within(card).getByText('Kontoret')).toBeOnTheScreen();
    expect(within(card).getByText('Inbjudningskod: ABC234')).toBeOnTheScreen();
    expect(within(card).getByText('Veckan från måndag 8/3')).toBeOnTheScreen();
    expect(within(card).getByLabelText('Plats 2, Kim (du), 25 poäng')).toBeOnTheScreen();
  });

  it('joins with a code and shows the league', async () => {
    serve([]);
    await render(<PrivateLeaguesScreen onBack={jest.fn()} />);
    expect(await screen.findByText('Du är inte med i någon liga än.')).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText('Inbjudningskod'), 'abc234');
    await fireEvent.press(screen.getByRole('button', { name: 'Gå med' }));
    expect(calls).toContainEqual(['join_private_league', { code: 'abc234' }]);
    expect(await screen.findByTestId(`league-${OFFICE.id}`)).toBeOnTheScreen();
  });

  it('shows why joining failed', async () => {
    serve([], {
      join_private_league: () => {
        throw rpcFailure('league_full');
      },
    });
    await render(<PrivateLeaguesScreen onBack={jest.fn()} />);
    await fireEvent.changeText(await screen.findByLabelText('Inbjudningskod'), 'ABC234');
    await fireEvent.press(screen.getByRole('button', { name: 'Gå med' }));
    expect(await screen.findByText('Ligan är full (50 spelare).')).toBeOnTheScreen();
  });

  it('only Club members can create a league', async () => {
    await render(<PrivateLeaguesScreen onBack={jest.fn()} />);
    await screen.findByTestId(`league-${OFFICE.id}`);
    expect(screen.queryByRole('button', { name: 'Skapa liga' })).toBeNull();
    useEntitlements.setState({ club: true, clubExpiresAt: '2099-01-01T00:00:00.000Z' });
    await fireEvent.changeText(await screen.findByLabelText('Ligans namn'), 'Familjen');
    await fireEvent.press(screen.getByRole('button', { name: 'Skapa liga' }));
    expect(calls).toContainEqual(['create_private_league', { name: 'Familjen', lang: 'sv' }]);
    expect(await screen.findByText('Familjen')).toBeOnTheScreen();
  });

  it('leaves a league', async () => {
    await render(<PrivateLeaguesScreen onBack={jest.fn()} />);
    const card = await screen.findByTestId(`league-${OFFICE.id}`);
    await fireEvent.press(within(card).getByRole('button', { name: 'Lämna Kontoret' }));
    expect(calls).toContainEqual(['leave_private_league', { leagueId: OFFICE.id }]);
    expect(screen.queryByTestId(`league-${OFFICE.id}`)).toBeNull();
  });

  it('is hidden from the daily leaderboard while Club is not on sale (BJ-368)', async () => {
    await render(<DailyLeaderboardScreen onBack={jest.fn()} />);
    await screen.findByText('Ingen har spelat än idag.');
    expect(screen.queryByRole('button', { name: 'Ligor med vänner' })).toBeNull();
  });

  it('is reachable from the daily leaderboard once the club flag is on', async () => {
    useAppVersion.setState({ flags: { club: true } });
    const push = jest.spyOn(router, 'push').mockImplementation(() => undefined);
    await render(<DailyLeaderboardScreen onBack={jest.fn()} />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Ligor med vänner' }));
    expect(push).toHaveBeenCalledWith('/daily/private');
  });

  it('a Club member always sees it', async () => {
    useEntitlements.setState({ club: true, clubExpiresAt: '2099-01-01T00:00:00.000Z' });
    await render(<DailyLeaderboardScreen onBack={jest.fn()} />);
    expect(await screen.findByRole('button', { name: 'Ligor med vänner' })).toBeOnTheScreen();
  });
});
