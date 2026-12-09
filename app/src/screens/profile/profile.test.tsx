import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Platform } from 'react-native';

import * as upsell from '@/pro/upsell';
import { useConnectivity } from '@/stores/connectivity';
import { useDailyStatus } from '@/stores/dailyStatus';
import { useEntitlements } from '@/stores/entitlements';
import { useSession } from '@/stores/session';
import { useStatsCache } from '@/stores/statsCache';
import { useSettings } from '@/stores/settings';

import { fakeSupabase, resetStores, rpcFailure, testProfile } from '../../../test/utils';
import { ProfileStatsScreen } from './ProfileStatsScreen';

const STATS = {
  gamesPlayed: 42,
  wins: 9,
  averageRoundPoints: 37.6,
  bestRound: 95,
  mostUsedLetter: 'S',
  dailyStreak: 4,
};
const NEW_PLAYER = { ...STATS, gamesPlayed: 0, wins: 0, averageRoundPoints: 0, bestRound: 0 };

const NOW = Date.parse('2026-12-01T13:05:00Z'); // 14:05 in Stockholm

let calls: number;
function serve(stats: unknown) {
  calls = 0;
  fakeSupabase({
    get_my_stats: () => {
      calls += 1;
      return stats;
    },
  });
}

function renderProfile(props: Partial<Parameters<typeof ProfileStatsScreen>[0]> = {}) {
  const onBack = jest.fn();
  const onEdit = jest.fn();
  const onExtended = jest.fn();
  const result = render(
    <ProfileStatsScreen
      onBack={onBack}
      onEdit={onEdit}
      onExtended={onExtended}
      now={() => NOW}
      {...props}
    />,
  );
  return { onBack, onEdit, onExtended, done: result };
}

beforeEach(() => {
  useSession.setState({ profile: testProfile({ nickname: 'Kim', avatar: 'a01' }) });
  useStatsCache.setState({ stats: null, fetchedAt: null });
  useDailyStatus.setState({
    byLang: {
      sv: { lastPlayedDate: '2026-11-30', streak: 1 },
      ro: { lastPlayedDate: null, streak: 0 },
    },
  });
  serve(STATS);
});
afterEach(() => {
  jest.restoreAllMocks();
  resetStores();
  useEntitlements.setState({ pro: false });
});

describe('ProfileStatsScreen', () => {
  it('shows the server stats as tiles that read value and label', async () => {
    await renderProfile().done;
    expect(await screen.findByLabelText('42 matcher')).toBeOnTheScreen();
    expect(screen.getByLabelText('9 vinster')).toBeOnTheScreen();
    expect(screen.getByLabelText('38 p snitt/omgång')).toBeOnTheScreen();
    expect(screen.getByLabelText('95 p bästa omgång')).toBeOnTheScreen();
    expect(screen.getByLabelText('S vanligaste bokstav')).toBeOnTheScreen();
    expect(screen.getByLabelText('4 dagars svit')).toBeOnTheScreen();
    expect(screen.getByText('Kim')).toBeOnTheScreen();
    expect(calls).toBe(1);
  });

  it("keeps each country's own streak: the stats show the best over countries (BJ-358)", async () => {
    await renderProfile().done;
    await screen.findByLabelText('4 dagars svit');
    expect(useDailyStatus.getState().byLang.sv).toMatchObject({
      lastPlayedDate: '2026-11-30',
      streak: 1,
    });
  });

  it('shows a dash when no letter has been used yet', async () => {
    serve({ ...STATS, mostUsedLetter: null });
    await renderProfile().done;
    expect(await screen.findByLabelText('– vanligaste bokstav')).toBeOnTheScreen();
  });

  it('has an empty state for new players', async () => {
    serve({ ...NEW_PLAYER, dailyStreak: 0 });
    await renderProfile().done;
    expect(
      await screen.findByText('Spela din första match så fyller vi på här!'),
    ).toBeOnTheScreen();
    expect(screen.queryByLabelText('0 matcher')).toBeNull();
  });

  it('a new player with a daily streak still sees the tiles', async () => {
    serve(NEW_PLAYER);
    await renderProfile().done;
    expect(await screen.findByLabelText('4 dagars svit')).toBeOnTheScreen();
  });

  it('edits the profile and goes back', async () => {
    const { onBack, onEdit, done } = renderProfile();
    await done;
    await fireEvent.press(await screen.findByRole('button', { name: 'Ändra namn och figur' }));
    expect(onEdit).toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Tillbaka' }));
    expect(onBack).toHaveBeenCalled();
  });

  it('opens the extended stats (BJ-272); free players see a calm Pro note', async () => {
    const { onExtended, done } = renderProfile();
    await done;
    await fireEvent.press(await screen.findByRole('button', { name: 'Utökad statistik' }));
    expect(onExtended).toHaveBeenCalled();
    expect(screen.getByText('Med Pro får du statistik per kategori.')).toBeOnTheScreen();

    useEntitlements.setState({ pro: true });
    await renderProfile().done;
    expect(await screen.findByRole('button', { name: 'Utökad statistik' })).toBeOnTheScreen();
    expect(screen.queryByText('Med Pro får du statistik per kategori.')).toBeNull();
  });

  it('the Pro note follows canShowUpsell', async () => {
    jest.spyOn(upsell, 'canShowUpsell').mockReturnValue(false);
    await renderProfile().done;
    expect(await screen.findByRole('button', { name: 'Utökad statistik' })).toBeOnTheScreen();
    expect(screen.queryByText('Med Pro får du statistik per kategori.')).toBeNull();
  });

  it('in the browser the note says Pro is in the app', async () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    await renderProfile().done;
    expect(await screen.findByText('Pro och kategoripaket finns i appen.')).toBeOnTheScreen();
    expect(screen.queryByText('Med Pro får du statistik per kategori.')).toBeNull();
  });

  it('shows the Pro badge and toggle for Pro players only', async () => {
    await renderProfile().done;
    await screen.findByLabelText('42 matcher');
    expect(screen.queryByText('Pro')).toBeNull();
    expect(screen.queryByText('Visa Pro-märke')).toBeNull();

    useEntitlements.setState({ pro: true });
    await renderProfile().done;
    await screen.findByLabelText('42 matcher');
    expect(screen.getByText('Pro')).toBeOnTheScreen();
    expect(screen.getByText('Visa Pro-märke')).toBeOnTheScreen();
  });

  it('offline: shows the last stats with when they were fetched', async () => {
    await renderProfile().done;
    await screen.findByLabelText('42 matcher');
    expect(useStatsCache.getState().fetchedAt).toBe(NOW);

    fakeSupabase({
      get_my_stats: () => {
        throw new Error('Network request failed');
      },
    });
    await renderProfile({ now: () => NOW + 3_600_000 }).done;
    expect(await screen.findByText('Senast uppdaterad 14:05')).toBeOnTheScreen();
    expect(screen.getByLabelText('42 matcher')).toBeOnTheScreen();
  });

  it('without a cache an error has a retry', async () => {
    let fail = true;
    fakeSupabase({
      get_my_stats: () => {
        if (fail) throw rpcFailure('rate_limited');
        return STATS;
      },
    });
    await renderProfile().done;
    expect(
      await screen.findByText('Lugn i stormen! Vänta en stund och försök igen.'),
    ).toBeOnTheScreen();
    fail = false;
    await fireEvent.press(screen.getByRole('button', { name: 'Försök igen' }));
    expect(await screen.findByLabelText('42 matcher')).toBeOnTheScreen();
  });

  it('refetches when the connection comes back', async () => {
    useConnectivity.setState({ online: false });
    await renderProfile().done;
    expect(calls).toBe(0);
    await act(() => useConnectivity.setState({ online: true }));
    expect(await screen.findByLabelText('42 matcher')).toBeOnTheScreen();
    expect(calls).toBe(1);
  });

  it('renders before the profile has loaded', async () => {
    useSession.setState({ profile: null });
    await renderProfile().done;
    expect(await screen.findByLabelText('42 matcher')).toBeOnTheScreen();
  });

  it('uses English in English', async () => {
    useSettings.setState({ language: 'en' });
    await renderProfile().done;
    expect(await screen.findByLabelText('42 games')).toBeOnTheScreen();
    expect(screen.getByLabelText('4 day streak')).toBeOnTheScreen();
  });
});
