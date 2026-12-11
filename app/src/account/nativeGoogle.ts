import {
  GoogleSignin,
  isErrorWithCode,
  statusCodes,
} from '@react-native-google-signin/google-signin';

import { GOOGLE_WEB_CLIENT_ID } from '../config/brand';

/** Returns a Google ID token, or `null` when the player closed the picker. */
export type GetIdToken = () => Promise<string | null>;

/**
 * Android's own Google account picker (BJ-450). Unlike the browser round trip it names Kubi, not
 * the Supabase project address. Google recognises the app by its package and signing key (the
 * Android OAuth client); the token is issued to the Web client so Supabase can verify it.
 */
export const googleIdToken: GetIdToken = async () => {
  GoogleSignin.configure({ webClientId: GOOGLE_WEB_CLIENT_ID });
  try {
    await GoogleSignin.hasPlayServices();
    const res = await GoogleSignin.signIn();
    if (res.type !== 'success') return null;
    if (!res.data.idToken) throw new Error('no ID token');
    // Supabase holds the session; forgetting the choice shows the picker again next time.
    await GoogleSignin.signOut().catch(() => null);
    return res.data.idToken;
  } catch (err) {
    if (isErrorWithCode(err) && err.code === statusCodes.SIGN_IN_CANCELLED) return null;
    throw err;
  }
};
