import Constants from 'expo-constants';
import { Linking, Platform } from 'react-native';

import { ApiError, toApiError } from '../api/errors';
import { getSupabase } from '../api/supabase';
import { resetAccountStores } from '../privacy/deleteMyData';
import { resetSession, useSession } from '../stores/session';

/**
 * Optional Google account (BJ-137, FR-004). The player stays anonymous until they link Google in
 * Settings; Supabase Auth then adds the Google identity to the same auth user, so the user id —
 * and Pro, stats and saved sets keyed on it — stays the same. On a new phone, "Logga in med
 * Google" switches to that player. Pro can still be restored through the store without an
 * account (BJ-263).
 *
 * The OAuth page opens in the browser and returns to `kubi://auth-callback?code=…`
 * (PKCE), handled by the `auth-callback` route with `completeGoogleAuth`. Supabase needs the
 * Google provider, manual linking and this redirect URL enabled (OQ-73).
 * The browser game cannot open `kubi://`, so on the web the round trip returns to
 * `<origin><baseUrl>/auth-callback/` in the same tab (BJ-448); that URL is allowed in Supabase too.
 * On Android the system account picker returns a Google ID token instead (BJ-450,
 * `nativeGoogleAuth`), so the consent screen names Kubi rather than the Supabase address.
 */
export const AUTH_REDIRECT = 'kubi://auth-callback';

/** Where Google sends the player back: the app scheme, or the browser game's callback page. */
export function authRedirect(
  platform: string = Platform.OS,
  origin: string | undefined = globalThis.location?.origin,
  baseUrl: string | undefined = Constants.expoConfig?.experiments?.baseUrl,
): string {
  if (platform !== 'web' || !origin) return AUTH_REDIRECT;
  return `${origin}${(baseUrl ?? '').replace(/\/$/u, '')}/auth-callback/`;
}

const oauth = (redirectTo: string) => ({
  provider: 'google' as const,
  options: { redirectTo, skipBrowserRedirect: true },
});

export type OpenUrl = (url: string) => Promise<unknown>;

/** Native: the system browser. Web: the same tab, so the game picks the session up on return. */
const openInBrowser: OpenUrl = (url) => {
  if (Platform.OS === 'web' && globalThis.location) {
    globalThis.location.assign(url);
    return Promise.resolve();
  }
  return Linking.openURL(url);
};

interface AuthUserLike {
  app_metadata?: { providers?: unknown };
  identities?: { provider: string }[] | null;
}

/** Whether a Supabase user has a Google identity. */
export function isGoogleLinked(user: AuthUserLike | null | undefined): boolean {
  if (!user) return false;
  const providers = user.app_metadata?.providers;
  if (Array.isArray(providers) && providers.includes('google')) return true;
  return (user.identities ?? []).some((i) => i.provider === 'google');
}

async function openOAuth(
  start: Promise<{ data: { url?: string | null } | null; error: unknown }>,
  open: OpenUrl,
): Promise<void> {
  const { data, error } = await start;
  if (error) throw toApiError(error);
  if (!data?.url) throw new ApiError('unknown', 'no OAuth URL');
  await open(data.url);
}

/** Links Google to the signed-in (anonymous) player: opens Google's consent page. */
export function startGoogleLink(
  open: OpenUrl = openInBrowser,
  redirectTo: string = authRedirect(),
): Promise<void> {
  return openOAuth(getSupabase().auth.linkIdentity(oauth(redirectTo)), open);
}

/** Signs in as the player linked to a Google account (e.g. on a new phone). */
export function startGoogleSignIn(
  open: OpenUrl = openInBrowser,
  redirectTo: string = authRedirect(),
): Promise<void> {
  return openOAuth(getSupabase().auth.signInWithOAuth(oauth(redirectTo)), open);
}

export type GoogleAuthResult = 'linked' | 'signedIn' | 'cancelled' | 'alreadyLinked' | 'failed';

/** Toast tone for each outcome (`account.result.*`). */
export const RESULT_TONE: Record<GoogleAuthResult, 'success' | 'info' | 'error'> = {
  linked: 'success',
  signedIn: 'success',
  cancelled: 'info',
  alreadyLinked: 'error',
  failed: 'error',
};

export interface AuthCallbackParams {
  code?: string;
  error?: string;
  errorCode?: string;
}

/**
 * Finishes the OAuth round trip. Same user id as before: the account was linked and nothing on
 * the phone changes. Another user id: the phone switches to that player, so the old player's
 * local data is cleared and the session restarts (the server's settings are applied by
 * settingsSync). The old anonymous account is left as it is (OQ-73).
 */
export async function completeGoogleAuth(params: AuthCallbackParams): Promise<GoogleAuthResult> {
  if (params.errorCode === 'identity_already_exists') return 'alreadyLinked';
  if (params.error === 'access_denied') return 'cancelled';
  if (params.error || !params.code) return 'failed';

  const { data, error } = await getSupabase().auth.exchangeCodeForSession(params.code);
  if (error) return failure(error);
  return switchTo(data.session?.user.id);
}

async function switchTo(userId: string | undefined): Promise<GoogleAuthResult> {
  if (!userId) return 'failed';
  if (userId === useSession.getState().userId) return 'linked';

  resetAccountStores();
  resetSession();
  await useSession.getState().bootstrap();
  return 'signedIn';
}

const failure = (error: unknown): GoogleAuthResult =>
  (error as { code?: string }).code === 'identity_already_exists' ? 'alreadyLinked' : 'failed';

/**
 * Native Android flow (BJ-450): links the Google ID token to the current player, or signs in as
 * the player it belongs to. Same outcomes as the browser round trip.
 */
export async function nativeGoogleAuth(
  mode: 'link' | 'signIn',
  getIdToken: () => Promise<string | null>,
): Promise<GoogleAuthResult> {
  const token = await getIdToken();
  if (!token) return 'cancelled';
  const auth = getSupabase().auth;
  if (mode === 'link') {
    const { error } = await auth.linkIdentity({ provider: 'google', token });
    return error ? failure(error) : 'linked';
  }
  const { data, error } = await auth.signInWithIdToken({ provider: 'google', token });
  return error ? failure(error) : switchTo(data.session?.user.id);
}
