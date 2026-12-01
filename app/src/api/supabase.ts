import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import { bundledEnv, readPublicConfig, type PublicConfig } from '../config/env';

/**
 * Builds the Supabase client from the public config. The session is persisted in AsyncStorage
 * (anonymous user id only; no PII, NFR-PRIV-1) and refreshed automatically.
 */
export function createSupabase(config: PublicConfig): SupabaseClient {
  return createClient(config.supabaseUrl, config.supabaseKey, {
    auth: {
      storage: AsyncStorage,
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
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
