import { Text } from 'react-native';
import { renderRouter, screen } from 'expo-router/testing-library';

import AuthCallback from '../../app/auth-callback';
import { useToasts } from '../../src/components/Toast';
import { useSession } from '../../src/stores/session';
import { fakeSupabase, resetStores, TEST_USER_ID, testProfile } from '../utils';

const routes = {
  'auth-callback': AuthCallback,
  'settings/index': function Settings() {
    return <Text>settings</Text>;
  },
};

afterEach(resetStores);

describe('auth-callback route (BJ-137)', () => {
  it('finishes the Google link and returns to Settings', async () => {
    const fake = fakeSupabase({}, { session: true });
    useSession.setState({ status: 'ready', userId: TEST_USER_ID, profile: testProfile() });
    await renderRouter(routes, { initialUrl: '/auth-callback?code=abc' });
    expect(await screen.findByText('settings')).toBeOnTheScreen();
    expect(fake.auth.exchangeCodeForSession).toHaveBeenCalledWith('abc');
    expect(useToasts.getState().current).toMatchObject({
      text: 'Google-kontot är kopplat.',
      tone: 'success',
    });
  });

  it('tells the player when the Google account belongs to someone else', async () => {
    fakeSupabase({}, { session: true });
    await renderRouter(routes, {
      initialUrl: '/auth-callback?error=server_error&error_code=identity_already_exists',
    });
    expect(await screen.findByText('settings')).toBeOnTheScreen();
    expect(useToasts.getState().current).toMatchObject({ tone: 'error' });
    expect(useToasts.getState().current?.text).toMatch(/annan spelare/);
  });
});
