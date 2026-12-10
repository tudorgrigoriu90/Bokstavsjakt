import { fireEvent, render, screen } from '@testing-library/react-native';
import { Share } from 'react-native';

import { makeT } from '@/i18n';
import { useEntitlements } from '@/stores/entitlements';
import { useSession } from '@/stores/session';

import { fakeSupabase, resetStores, rpcFailure, testProfile } from '../../../test/utils';
import { ProfileStatsScreen } from './ProfileStatsScreen';
import { WrappedScreen, wrappedShareText } from './WrappedScreen';

const WRAPPED = {
  year: 2026,
  daysPlayed: 143,
  dailyPoints: 5210,
  bestDailyRank: 2,
  longestStreak: 31,
  shieldsUsed: 4,
  bestLeague: 'gold',
  rareAnswers: [{ text: 'Blåhake', category: 'Fågel', letter: 'B' }],
};
const STATS = {
  gamesPlayed: 12,
  wins: 3,
  averageRoundPoints: 31.5,
  bestRound: 80,
  mostUsedLetter: 'B',
  dailyStreak: 9,
  shieldsLeft: 1,
};

beforeEach(() => {
  useSession.setState({ userId: 'u1', profile: testProfile({ nickname: 'Kim' }) });
  fakeSupabase({ get_wrapped: () => WRAPPED, get_my_stats: () => STATS });
  useEntitlements.setState({ club: false, clubExpiresAt: null });
});
afterEach(() => {
  resetStores();
  jest.restoreAllMocks();
});

describe('WrappedScreen (BJ-344)', () => {
  it('shows my year from the server numbers', async () => {
    await render(<WrappedScreen onBack={jest.fn()} />);
    expect(await screen.findByText('Ditt 2026 i Kubi')).toBeOnTheScreen();
    expect(screen.getByText('143 dagar med dagens utmaning')).toBeOnTheScreen();
    expect(screen.getByText('5210 poäng')).toBeOnTheScreen();
    expect(screen.getByText('Längsta svit: 31 dagar')).toBeOnTheScreen();
    expect(screen.getByText('Bästa placering: 2')).toBeOnTheScreen();
    expect(screen.getByText('Högsta liga: Guldligan')).toBeOnTheScreen();
    expect(screen.getByText('Ovanligaste svar: Blåhake (Fågel, B)')).toBeOnTheScreen();
  });

  it('shares only my own numbers, never a nickname or someone else’s answer (AC2)', async () => {
    const share = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    await render(<WrappedScreen onBack={jest.fn()} />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Dela' }));
    const message = (share.mock.calls[0]?.[0] as { message: string }).message;
    expect(message).toBe(
      [
        'Mitt 2026 i Kubi',
        '📅 143 dagar · 5210 poäng',
        '🔥 Längsta svit: 31 dagar',
        '🏆 Högsta liga: Guldligan',
      ].join('\n'),
    );
    expect(message).not.toContain('Kim');
    expect(message).not.toContain('Blåhake');
  });

  it('leaves out what the year does not have', () => {
    const text = wrappedShareText(makeT('sv'), { ...WRAPPED, longestStreak: 0, bestLeague: null });
    expect(text.split('\n')).toHaveLength(2);
  });

  it('shows the reason when it is not open', async () => {
    fakeSupabase({
      get_wrapped: () => {
        throw rpcFailure('wrong_state');
      },
    });
    await render(<WrappedScreen onBack={jest.fn()} />);
    expect(await screen.findByText('Årets sammanfattning öppnar 1 december.')).toBeOnTheScreen();
  });
});

describe('profile with Club (BJ-344)', () => {
  const DECEMBER = () => Date.parse('2026-12-10T12:00:00Z');

  it('shows the shields left and opens Wrapped in December; no upsell for members', async () => {
    useEntitlements.setState({ club: true, clubExpiresAt: '2027-01-10T00:00:00.000Z' });
    const onWrapped = jest.fn();
    await render(
      <ProfileStatsScreen
        onBack={jest.fn()}
        onEdit={jest.fn()}
        onExtended={jest.fn()}
        onWrapped={onWrapped}
        now={DECEMBER}
      />,
    );
    expect(await screen.findByText('Sköldar kvar i månaden: 1 av 2')).toBeOnTheScreen();
    expect(screen.queryByText(/Med Pro får du/)).toBeNull();
    await fireEvent.press(screen.getByText('Ditt år i Kubi'));
    expect(onWrapped).toHaveBeenCalled();
  });

  it('has no Wrapped row or shields without Club', async () => {
    // Without Club the server sends shieldsLeft: null.
    fakeSupabase({ get_my_stats: () => ({ ...STATS, shieldsLeft: null }) });
    await render(
      <ProfileStatsScreen
        onBack={jest.fn()}
        onEdit={jest.fn()}
        onExtended={jest.fn()}
        onWrapped={jest.fn()}
        now={DECEMBER}
      />,
    );
    await screen.findByText('12');
    expect(screen.queryByText('Ditt år i Kubi')).toBeNull();
    expect(screen.queryByText(/Sköldar kvar/)).toBeNull();
  });
});
