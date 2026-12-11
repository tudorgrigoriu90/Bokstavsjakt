/** The product name is a brand, identical in every language (not an i18n string). */
export const APP_NAME = 'Kubi';

/** Android application id (app.json `android.package`, OQ-98); the hard update block links here (BJ-332). */
export const ANDROID_PACKAGE = 'se.nyttaai.kubi';
export const PLAY_STORE_URL = `https://play.google.com/store/apps/details?id=${ANDROID_PACKAGE}`;

/**
 * Google OAuth Web client ("Kubi Supabase", BJ-450). Native sign-in asks Google for an ID token
 * issued to this client, which Supabase accepts because the same id is in its Google provider.
 * A client id is public (it ships in every app); the client secret lives only in Supabase.
 */
export const GOOGLE_WEB_CLIENT_ID =
  '129885836291-n9mte4bfs003gd1b7nhes5ncjnt4nikq.apps.googleusercontent.com';
