import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { fakeSupabase, resetStores, TEST_USER_ID, testProfile } from '../../test/utils';
import { useSettings } from '../stores/settings';
import { useSession } from '../stores/session';
import { useGameHistory } from '../stores/gameHistory';
import { useToasts } from '../components/Toast';
import {
  AUTH_REDIRECT,
  authRedirect,
  completeGoogleAuth,
  isGoogleLinked,
  nativeGoogleAuth,
  startGoogleLink,
  startGoogleSignIn,
} from './googleAccount';
import { defaultIdToken, GoogleAccountSection } from './GoogleAccountSection';
import { googleIdToken } from './nativeGoogle';

afterEach(resetStores);

const OTHER = '00000000-0000-4000-8000-0000000000aa';

describe('Google account linking (BJ-137)', () => {
  it('returns to the Kubi scheme (OQ-98)', () => {
    expect(AUTH_REDIRECT).toBe('kubi://auth-callback');
    expect(authRedirect('android')).toBe('kubi://auth-callback');
  });

  it('returns to the browser game on the web (BJ-448)', () => {
    expect(authRedirect('web', 'https://kubi.nytta-ai.se', '/play')).toBe(
      'https://kubi.nytta-ai.se/play/auth-callback/',
    );
    expect(authRedirect('web', 'http://localhost:8081', undefined)).toBe(
      'http://localhost:8081/auth-callback/',
    );
  });

  it('uses the web redirect when linking in the browser (BJ-448)', async () => {
    const fake = fakeSupabase({}, { session: true });
    const open = jest.fn(async () => undefined);
    await startGoogleLink(open, 'https://kubi.nytta-ai.se/play/auth-callback/');
    expect(fake.auth.linkIdentity).toHaveBeenCalledWith({
      provider: 'google',
      options: {
        redirectTo: 'https://kubi.nytta-ai.se/play/auth-callback/',
        skipBrowserRedirect: true,
      },
    });
  });

  it('links the current player and opens the Google page', async () => {
    const fake = fakeSupabase({}, { session: true });
    const open = jest.fn(async () => undefined);
    await startGoogleLink(open);
    expect(fake.auth.linkIdentity).toHaveBeenCalledWith({
      provider: 'google',
      options: { redirectTo: AUTH_REDIRECT, skipBrowserRedirect: true },
    });
    expect(open).toHaveBeenCalledWith('https://auth.example/link');
  });

  it('signs in with Google on a new phone', async () => {
    const fake = fakeSupabase({}, { session: true });
    const open = jest.fn(async () => undefined);
    await startGoogleSignIn(open);
    expect(fake.auth.signInWithOAuth).toHaveBeenCalledWith({
      provider: 'google',
      options: { redirectTo: AUTH_REDIRECT, skipBrowserRedirect: true },
    });
    expect(open).toHaveBeenCalledWith('https://auth.example/signin');
  });

  it('throws when Supabase refuses to start (e.g. linking switched off)', async () => {
    const fake = fakeSupabase({}, { session: true });
    fake.auth.linkIdentity.mockResolvedValueOnce({
      data: null,
      error: { message: 'Manual linking is disabled' },
    });
    await expect(startGoogleLink(jest.fn())).rejects.toMatchObject({ code: 'unknown' });
  });

  it('a link keeps the same player: nothing local is reset', async () => {
    const fake = fakeSupabase({}, { session: true });
    useSession.setState({ status: 'ready', userId: TEST_USER_ID, profile: testProfile() });
    useGameHistory.setState({ roomId: 'r' });
    expect(await completeGoogleAuth({ code: 'abc' })).toBe('linked');
    expect(fake.auth.exchangeCodeForSession).toHaveBeenCalledWith('abc');
    expect(useGameHistory.getState().roomId).toBe('r');
    expect(useSession.getState().userId).toBe(TEST_USER_ID);
  });

  it('a sign-in as another player switches the phone to that player', async () => {
    const fake = fakeSupabase(
      { ensure_profile: () => testProfile({ userId: OTHER, nickname: 'Länkad' }) },
      { session: true },
    );
    useSession.setState({ status: 'ready', userId: TEST_USER_ID, profile: testProfile() });
    useGameHistory.setState({ roomId: 'r' });
    useSettings.setState({ language: 'ro' });
    const other = { id: OTHER };
    fake.auth.exchangeCodeForSession.mockResolvedValueOnce({
      data: { session: { user: other }, user: other },
      error: null,
    });
    fake.auth.getSession.mockResolvedValue({ data: { session: { user: other } }, error: null });

    expect(await completeGoogleAuth({ code: 'abc' })).toBe('signedIn');
    expect(useSession.getState()).toMatchObject({ status: 'ready', userId: OTHER });
    expect(useSession.getState().profile?.nickname).toBe('Länkad');
    // The old player's local history is gone; the device settings stay until the server's apply.
    expect(useGameHistory.getState().roomId).toBeNull();
    expect(useSettings.getState().language).toBe('ro');
  });

  it.each([
    [{ error: 'access_denied' }, 'cancelled'],
    [{ error: 'server_error', errorCode: 'identity_already_exists' }, 'alreadyLinked'],
    [{ error: 'server_error' }, 'failed'],
    [{}, 'failed'],
  ] as const)('a callback with %j is %s', async (params, result) => {
    fakeSupabase({}, { session: true });
    expect(await completeGoogleAuth(params)).toBe(result);
  });

  it('a failed code exchange is reported', async () => {
    const fake = fakeSupabase({}, { session: true });
    fake.auth.exchangeCodeForSession.mockResolvedValueOnce({
      data: { session: null, user: null },
      error: { message: 'Identity is already linked', code: 'identity_already_exists' },
    });
    expect(await completeGoogleAuth({ code: 'abc' })).toBe('alreadyLinked');
    fake.auth.exchangeCodeForSession.mockResolvedValueOnce({
      data: { session: null, user: null },
      error: { message: 'invalid flow state' },
    });
    expect(await completeGoogleAuth({ code: 'abc' })).toBe('failed');
  });

  it('knows whether a user has a Google identity', () => {
    expect(isGoogleLinked(null)).toBe(false);
    expect(isGoogleLinked({ app_metadata: {}, identities: [] })).toBe(false);
    expect(isGoogleLinked({ app_metadata: { providers: ['anonymous', 'google'] } })).toBe(true);
    expect(isGoogleLinked({ app_metadata: {}, identities: [{ provider: 'google' }] })).toBe(true);
  });
});

describe('GoogleAccountSection (BJ-137)', () => {
  it('offers to link, and to sign in after a warning', async () => {
    const fake = fakeSupabase({}, { session: true });
    const open = jest.fn(async () => undefined);
    await render(<GoogleAccountSection openUrl={open} />);
    expect(await screen.findByText(/följer Pro och statistik med/)).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Koppla Google-konto' }));
    await waitFor(() => expect(open).toHaveBeenCalledWith('https://auth.example/link'));

    await fireEvent.press(screen.getByRole('button', { name: 'Logga in med Google' }));
    expect(screen.getByText(/byter till spelaren/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Logga in' }));
    await waitFor(() => expect(fake.auth.signInWithOAuth).toHaveBeenCalled());
    expect(open).toHaveBeenCalledWith('https://auth.example/signin');
  });

  it('shows a linked account and no buttons', async () => {
    const fake = fakeSupabase({}, { session: true });
    fake.auth.getSession.mockResolvedValue({
      data: { session: { user: { id: TEST_USER_ID, app_metadata: { providers: ['google'] } } } },
      error: null,
    });
    await render(<GoogleAccountSection openUrl={jest.fn()} />);
    expect(await screen.findByText('Kopplat till Google ✓')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Koppla Google-konto' })).toBeNull();
  });

  it('shows an error when Google cannot be opened', async () => {
    const fake = fakeSupabase({}, { session: true });
    fake.auth.linkIdentity.mockResolvedValueOnce({
      data: null,
      error: { message: 'Failed to fetch' },
    });
    await render(<GoogleAccountSection openUrl={jest.fn()} />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Koppla Google-konto' }));
    await waitFor(() =>
      expect(useToasts.getState().current?.text).toBe('Ingen anslutning. Vi försöker igen…'),
    );
  });
});

describe('native Google sign-in on Android (BJ-450)', () => {
  it('links the ID token to the current player', async () => {
    const fake = fakeSupabase({}, { session: true });
    useSession.setState({ status: 'ready', userId: TEST_USER_ID, profile: testProfile() });
    await expect(nativeGoogleAuth('link', async () => 'tok')).resolves.toBe('linked');
    expect(fake.auth.linkIdentity).toHaveBeenCalledWith({ provider: 'google', token: 'tok' });
  });

  it('a closed picker is cancelled and nothing is sent', async () => {
    const fake = fakeSupabase({}, { session: true });
    await expect(nativeGoogleAuth('link', async () => null)).resolves.toBe('cancelled');
    await expect(nativeGoogleAuth('signIn', async () => null)).resolves.toBe('cancelled');
    expect(fake.auth.linkIdentity).not.toHaveBeenCalled();
  });

  it('a Google account of another player is reported, other errors fail', async () => {
    const fake = fakeSupabase({}, { session: true });
    fake.auth.linkIdentity.mockResolvedValueOnce({
      data: null,
      error: { code: 'identity_already_exists' },
    });
    await expect(nativeGoogleAuth('link', async () => 'tok')).resolves.toBe('alreadyLinked');
    fake.auth.linkIdentity.mockResolvedValueOnce({ data: null, error: { message: 'x' } });
    await expect(nativeGoogleAuth('link', async () => 'tok')).resolves.toBe('failed');
  });

  it('signs in with the ID token and switches to that player', async () => {
    const fake = fakeSupabase(
      { ensure_profile: () => testProfile({ userId: OTHER, nickname: 'Länkad' }) },
      { session: true },
    );
    useSession.setState({ status: 'ready', userId: TEST_USER_ID, profile: testProfile() });
    fake.auth.signInWithIdToken.mockImplementation(async () => ({
      data: { session: { user: { id: OTHER } }, user: { id: OTHER } },
      error: null,
    }));
    await expect(nativeGoogleAuth('signIn', async () => 'tok')).resolves.toBe('signedIn');
    expect(fake.auth.signInWithIdToken).toHaveBeenCalledWith({ provider: 'google', token: 'tok' });
  });

  it('a refused sign-in fails', async () => {
    const fake = fakeSupabase({}, { session: true });
    fake.auth.signInWithIdToken.mockImplementation(async () => ({
      data: { session: null, user: null },
      error: { message: 'bad token' },
    }));
    await expect(nativeGoogleAuth('signIn', async () => 'tok')).resolves.toBe('failed');
  });

  it('the Settings buttons use the native picker and show the result', async () => {
    const fake = fakeSupabase({}, { session: true });
    useSession.setState({ status: 'ready', userId: TEST_USER_ID, profile: testProfile() });
    const idToken = jest.fn(async () => 'tok');
    await render(<GoogleAccountSection idToken={idToken} />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Koppla Google-konto' }));
    await waitFor(() =>
      expect(useToasts.getState().current?.text).toBe('Google-kontot är kopplat.'),
    );
    expect(fake.auth.linkIdentity).toHaveBeenCalledWith({ provider: 'google', token: 'tok' });
    expect(await screen.findByText('Kopplat till Google ✓')).toBeOnTheScreen();
  });

  it('a native failure is shown as an error toast with its reason (BJ-471)', async () => {
    fakeSupabase({}, { session: true });
    const idToken = jest.fn(async () => {
      throw new Error('PLAY_SERVICES_NOT_AVAILABLE');
    });
    await render(<GoogleAccountSection idToken={idToken} />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Koppla Google-konto' }));
    await waitFor(() =>
      expect(useToasts.getState().current?.text).toBe(
        'Det gick inte att ansluta till Google (PLAY_SERVICES_NOT_AVAILABLE). Försök igen.',
      ),
    );
  });

  it('names any other Google error code (BJ-471)', async () => {
    fakeSupabase({}, { session: true });
    const idToken = jest.fn(async () => {
      throw Object.assign(new Error('Network'), { code: 7 });
    });
    await render(<GoogleAccountSection idToken={idToken} />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Koppla Google-konto' }));
    await waitFor(() =>
      expect(useToasts.getState().current?.text).toBe(
        'Det gick inte att ansluta till Google (7). Försök igen.',
      ),
    );
  });

  it.each([['DEVELOPER_ERROR'], ['10'], [10]])(
    'a picker refused for the app signature (%s) falls back to the browser (BJ-477)',
    async (code) => {
      useToasts.setState({ current: null });
      const fake = fakeSupabase({}, { session: true });
      const openUrl = jest.fn(async () => undefined);
      const idToken = jest.fn(async () => {
        throw Object.assign(new Error('A non-recoverable sign in failure occurred'), { code });
      });
      await render(<GoogleAccountSection idToken={idToken} openUrl={openUrl} />);
      await fireEvent.press(await screen.findByRole('button', { name: 'Koppla Google-konto' }));
      await waitFor(() => expect(openUrl).toHaveBeenCalled());
      expect(fake.auth.linkIdentity).toHaveBeenCalledWith(
        expect.objectContaining({ provider: 'google' }),
      );
      expect(useToasts.getState().current).toBeNull();
    },
  );

  it('the browser fallback also signs in on a new phone (BJ-477)', async () => {
    const fake = fakeSupabase({}, { session: true });
    const openUrl = jest.fn(async () => undefined);
    const idToken = jest.fn(async () => {
      throw Object.assign(new Error('x'), { code: 'DEVELOPER_ERROR' });
    });
    await render(<GoogleAccountSection idToken={idToken} openUrl={openUrl} />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Logga in med Google' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Logga in' }));
    await waitFor(() => expect(openUrl).toHaveBeenCalled());
    expect(fake.auth.signInWithOAuth).toHaveBeenCalled();
  });
});

describe('default Google sign-in path (BJ-479)', () => {
  it('uses the browser on every platform while the native picker is switched off', () => {
    expect(defaultIdToken('android', false)).toBeNull();
    expect(defaultIdToken('ios', false)).toBeNull();
    expect(defaultIdToken('web', true)).toBeNull();
  });

  it('uses the Android picker only when it is switched on', () => {
    expect(defaultIdToken('android', true)).toBe(googleIdToken);
  });
});
