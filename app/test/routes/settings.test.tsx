import { router } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { AccessibilityInfo, Text } from 'react-native';

import AboutRoute from '../../app/settings/about';
import BlockedRoute from '../../app/settings/blocked';
import SettingsRoute from '../../app/settings/index';
import { useSession } from '../../src/stores/session';
import { fakeSupabase, resetStores, testProfile } from '../utils';

function Home() {
  return <Text>hem</Text>;
}

beforeEach(() => {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
  fakeSupabase({ list_blocks: () => ({ blocks: [] }) });
});
afterEach(() => {
  jest.restoreAllMocks();
  resetStores();
});

const routes = {
  index: Home,
  'settings/index': SettingsRoute,
  'settings/blocked': BlockedRoute,
  'settings/about': AboutRoute,
};

describe('settings routes', () => {
  it('opens blocked players and Om appen in one tap and comes back', async () => {
    await renderRouter(routes, { initialUrl: '/' });
    await act(() => router.push('/settings'));
    await fireEvent.press(screen.getByRole('button', { name: 'Blockerade spelare' }));
    expect(screen).toHavePathname('/settings/blocked');
    expect(await screen.findByText('Du har inte blockerat någon.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Tillbaka' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Om appen' }));
    expect(screen).toHavePathname('/settings/about');
    await fireEvent.press(screen.getByRole('button', { name: 'Tillbaka' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Tillbaka' }));
    expect(screen).toHavePathname('/');
  });

  it('offers free chat when the profile confirmed 13+', async () => {
    useSession.setState({ profile: testProfile({ ageConfirmed: true }) });
    await renderRouter(routes, { initialUrl: '/settings' });
    expect(screen.getByRole('radio', { name: 'Fri chatt' })).toBeOnTheScreen();
  });
});
