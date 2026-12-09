import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import { getAppInfo } from '../config/appInfo';
import { bundledEnv, readPublicConfig, type PublicConfig } from '../config/env';

export interface SupabaseOptions {
  /** Sent as `x-app-version`; defaults to `version` in app.json. */
  appVersion?: string;
  /** Test hook. */
  fetch?: typeof fetch;
}

/**
 * Builds the Supabase client from the public config. The session is persisted in AsyncStorage
 * (anonymous user id only; no PII, NFR-PRIV-1) and refreshed automatically. Every request
 * carries `x-app-version`, so the server can refuse builds below the minimum with
 * `update_required` (OQ-56, BJ-304).
 */
export function createSupabase(
  config: PublicConfig,
  { appVersion = getAppInfo().version, fetch: customFetch }: SupabaseOptions = {},
): SupabaseClient {
  return createClient(config.supabaseUrl, config.supabaseKey, {
    auth: {
      storage: AsyncStorage,
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
      // Google linking returns `?code=` to the app (BJ-137): the PKCE flow needs no URL fragment.
      flowType: 'pkce',
    },
    global: {
      headers: { 'x-app-version': appVersion },
      ...(customFetch ? { fetch: customFetch } : {}),
    },
  });
}

let client: SupabaseClient | undefined;

/** The app-wide client, created on first use from the bundled public env. */
export function getSupabase(): SupabaseClient {
  client ??= createSupabase(readPublicConfig(bundledEnv()));
  return client;
}

/** Test hook: replace (or reset) the app-wide client. */
export function setSupabaseForTests(next: SupabaseClient | undefined): void {
  client = next;
}
