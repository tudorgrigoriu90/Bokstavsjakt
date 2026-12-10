import { useAppVersion } from '../../src/version/appVersion';
import { router } from 'expo-router';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import * as Sharing from 'expo-sharing';
import { AccessibilityInfo, Text } from 'react-native';

import IndexRoute from '../../app/index';
import AboutRoute from '../../app/settings/about';
import BlockedRoute from '../../app/settings/blocked';
import SettingsRoute from '../../app/settings/index';
import { useToasts } from '../../src/components/Toast';
import { useSession } from '../../src/stores/session';
import { completeOnboarding, fakeSupabase, resetStores, testProfile } from '../utils';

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

  it('"Radera mina data" deletes in two taps and returns to first launch (BJ-251)', async () => {
    const fake = fakeSupabase({
      list_blocks: () => ({ blocks: [] }),
      delete_my_data: () => ({ ok: true }),
      ensure_profile: () => testProfile(),
    });
    completeOnboarding();
    await renderRouter(
      { ...routes, index: IndexRoute, 'onboarding/language': () => <Text>första start</Text> },
      { initialUrl: '/' },
    );
    await act(() => router.push('/settings'));
    await fireEvent.press(screen.getByRole('button', { name: 'Radera mina data' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Avbryt' }));
    expect(fake.rpc).not.toHaveBeenCalledWith('delete_my_data', expect.anything());
    await fireEvent.press(screen.getByRole('button', { name: 'Radera mina data' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Radera allt' }));
    expect(await screen.findByText('första start')).toBeOnTheScreen();
    expect(fake.rpc).toHaveBeenCalledWith('delete_my_data', { p: {} });
    expect(useToasts.getState().current).toMatchObject({ text: 'Din data är raderad.' });
  });

  it('"Exportera mina data" shares a JSON file, once at a time (BJ-252)', async () => {
    let release: () => void = () => undefined;
    const fake = fakeSupabase({
      list_blocks: () => ({ blocks: [] }),
      export_my_data: () => new Promise((r) => (release = () => r({ profile: {} }))),
    });
    await renderRouter(routes, { initialUrl: '/settings' });
    const row = screen.getByRole('button', { name: 'Exportera mina data' });
    await fireEvent.press(row);
    await fireEvent.press(row);
    await act(async () => release());
    await waitFor(() =>
      expect(Sharing.shareAsync).toHaveBeenCalledWith(
        expect.stringMatching(/^file:\/\/\/cache\/bokstavsjakt-data-.*\.json$/),
        expect.objectContaining({
          mimeType: 'application/json',
          dialogTitle: 'Din data är klar att dela.',
        }),
      ),
    );
    expect(fake.rpc.mock.calls.filter(([n]) => n === 'export_my_data')).toHaveLength(1);
  });

  it('an export failure is a snackbar', async () => {
    fakeSupabase({
      list_blocks: () => ({ blocks: [] }),
      export_my_data: () => {
        throw new Error('Network request failed');
      },
    });
    await renderRouter(routes, { initialUrl: '/settings' });
    await fireEvent.press(screen.getByRole('button', { name: 'Exportera mina data' }));
    await waitFor(() => expect(useToasts.getState().current).toMatchObject({ tone: 'error' }));
  });

  it('offers free chat when the profile confirmed 13+', async () => {
    useAppVersion.setState({ flags: { freeTextChat: true } }); // off by default since BJ-371
    useSession.setState({ profile: testProfile({ ageConfirmed: true }) });
    await renderRouter(routes, { initialUrl: '/settings' });
    expect(screen.getByRole('radio', { name: 'Fri chatt' })).toBeOnTheScreen();
  });
});
