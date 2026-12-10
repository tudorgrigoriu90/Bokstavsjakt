import { router } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { Text } from 'react-native';

import DailyRoute from '../../app/daily/index';
import DailyLeaderboardRoute from '../../app/daily/leaderboard';
import { fakeSupabase } from '../utils';

function Home() {
  return <Text>hem</Text>;
}

const CHALLENGE = {
  date: '2026-12-01',
  letter: 'R',
  categories: ['Stad', 'Land', 'Djur'].map((name) => ({
    id: null,
    name,
    custom: false,
    dict: null,
  })),
  played: false,
};

const routes = {
  index: Home,
  'daily/index': DailyRoute,
  'daily/leaderboard': DailyLeaderboardRoute,
};

describe('/daily', () => {
  it('opens the daily challenge and goes back', async () => {
    fakeSupabase({ get_daily: () => CHALLENGE });
    await renderRouter(routes, { initialUrl: '/' });
    await act(() => router.push('/daily'));
    expect(await screen.findByRole('button', { name: 'Starta' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Tillbaka' }));
    expect(screen).toHavePathname('/');
  });

  it('opens the leaderboard from the results and comes back', async () => {
    fakeSupabase({
      get_daily: () => ({
        ...CHALLENGE,
        played: true,
        result: {
          date: '2026-12-01',
          letter: 'R',
          answers: CHALLENGE.categories.map(() => ({ text: '', valid: false, points: 0 })),
          total: 0,
          rank: null,
          players: 1,
          streak: 1,
          final: true,
        },
      }),
      get_daily_leaderboard: () => ({ top: [], me: null, friends: [], final: true }),
    });
    await renderRouter(routes, { initialUrl: '/' });
    await act(() => router.push('/daily'));
    await fireEvent.press(await screen.findByRole('button', { name: 'Topplista' }));
    expect(screen).toHavePathname('/daily/leaderboard');
    expect(await screen.findByText('Ingen har spelat än idag.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Tillbaka' }));
    expect(screen).toHavePathname('/daily');
  });
});
