import { router } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { AccessibilityInfo, Text } from 'react-native';

import EditProfileRoute from '../../app/profile/edit';
import ProfileRoute from '../../app/profile/index';
import SettingsRoute from '../../app/settings/index';
import { useSession } from '../../src/stores/session';
import { fakeSupabase, resetStores, testProfile } from '../utils';

function Home() {
  return <Text>hem</Text>;
}

const routes = {
  index: Home,
  'profile/index': ProfileRoute,
  'profile/edit': EditProfileRoute,
  'settings/index': SettingsRoute,
};

let saved: unknown[];
beforeEach(() => {
  saved = [];
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
  useSession.setState({ profile: testProfile({ nickname: 'Kim' }) });
  fakeSupabase({
    get_my_stats: () => ({
      gamesPlayed: 3,
      wins: 1,
      averageRoundPoints: 20,
      bestRound: 40,
      mostUsedLetter: 'K',
      dailyStreak: 2,
    }),
    update_profile: (p) => {
      saved.push(p);
      return testProfile({ nickname: 'Kimmy' });
    },
  });
});
afterEach(() => {
  jest.restoreAllMocks();
  resetStores();
});

describe('/profile', () => {
  it('shows the stats, edits the name and comes back', async () => {
    await renderRouter(routes, { initialUrl: '/' });
    await act(() => router.push('/profile'));
    expect(await screen.findByLabelText('3 matcher')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Ändra namn och figur' }));
    expect(screen).toHavePathname('/profile/edit');
    await fireEvent.changeText(screen.getByLabelText('Smeknamn'), 'Kimmy');
    await fireEvent.press(screen.getByRole('button', { name: 'Spara' }));
    expect(await screen.findByText('Kimmy')).toBeOnTheScreen();
    expect(screen).toHavePathname('/profile');
    expect(saved).toEqual([expect.objectContaining({ nickname: 'Kimmy' })]);
    await fireEvent.press(screen.getByRole('button', { name: 'Tillbaka' }));
    expect(screen).toHavePathname('/');
  });

  it('Inställningar opens the same edit form', async () => {
    await renderRouter(routes, { initialUrl: '/' });
    await act(() => router.push('/settings'));
    await fireEvent.press(screen.getByRole('button', { name: 'Namn och figur' }));
    expect(screen).toHavePathname('/profile/edit');
    await fireEvent.press(screen.getByRole('button', { name: 'Tillbaka' }));
    expect(screen).toHavePathname('/settings');
  });
});
