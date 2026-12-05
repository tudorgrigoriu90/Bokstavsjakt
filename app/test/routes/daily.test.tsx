import { router } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { Text } from 'react-native';

import DailyRoute from '../../app/daily';
import { fakeSupabase } from '../utils';

function Home() {
  return <Text>hem</Text>;
}

describe('/daily', () => {
  it('opens the daily challenge and goes back', async () => {
    fakeSupabase({
      get_daily: () => ({
        date: '2026-12-01',
        letter: 'R',
        categories: ['Stad', 'Land', 'Djur'].map((name) => ({
          id: null,
          name,
          custom: false,
          dict: null,
        })),
        played: false,
      }),
    });
    await renderRouter({ index: Home, daily: DailyRoute }, { initialUrl: '/' });
    await act(() => router.push('/daily'));
    expect(await screen.findByRole('button', { name: 'Starta' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Tillbaka' }));
    expect(screen).toHavePathname('/');
  });
});
