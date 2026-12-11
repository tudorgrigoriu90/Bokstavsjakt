import { GoogleSignin } from '@react-native-google-signin/google-signin';

import { GOOGLE_WEB_CLIENT_ID } from '../config/brand';
import { googleIdToken } from './nativeGoogle';

const g = GoogleSignin as unknown as Record<
  'signIn' | 'signOut' | 'configure' | 'hasPlayServices',
  jest.Mock
>;

describe('native Google sign-in (BJ-450)', () => {
  it('asks Google for an ID token issued to the Web client, then forgets the choice', async () => {
    g.signIn.mockResolvedValueOnce({ type: 'success', data: { idToken: 'tok' } });
    await expect(googleIdToken()).resolves.toBe('tok');
    expect(g.configure).toHaveBeenCalledWith({ webClientId: GOOGLE_WEB_CLIENT_ID });
    expect(g.hasPlayServices).toHaveBeenCalled();
    expect(g.signOut).toHaveBeenCalled();
  });

  it('the Web client id is a Google OAuth client id', () => {
    expect(GOOGLE_WEB_CLIENT_ID).toMatch(/^\d+-[a-z0-9]+\.apps\.googleusercontent\.com$/u);
  });

  it('a closed account picker is a cancel, not an error', async () => {
    g.signIn.mockResolvedValueOnce({ type: 'cancelled', data: null });
    await expect(googleIdToken()).resolves.toBeNull();
    g.signIn.mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'SIGN_IN_CANCELLED' }));
    await expect(googleIdToken()).resolves.toBeNull();
  });

  it('other failures are thrown, and a missing token is a failure', async () => {
    g.signIn.mockRejectedValueOnce(new Error('PLAY_SERVICES_NOT_AVAILABLE'));
    await expect(googleIdToken()).rejects.toThrow('PLAY_SERVICES_NOT_AVAILABLE');
    g.signIn.mockResolvedValueOnce({ type: 'success', data: { idToken: null } });
    await expect(googleIdToken()).rejects.toThrow('no ID token');
  });

  it('a failed sign-out does not lose the token', async () => {
    g.signIn.mockResolvedValueOnce({ type: 'success', data: { idToken: 'tok' } });
    g.signOut.mockRejectedValueOnce(new Error('x'));
    await expect(googleIdToken()).resolves.toBe('tok');
  });
});
