/**
 * Public client configuration (BJ-117). Only the Supabase URL and the *publishable* key may reach
 * the app bundle; a secret / service-role key is refused at startup (NFR-SEC-6).
 */
export interface PublicConfig {
  supabaseUrl: string;
  supabaseKey: string;
}

export class ConfigError extends Error {
  override name = 'ConfigError';
}

type Env = Record<string, string | undefined>;

function decodeJwtRole(token: string): string | undefined {
  const payload = token.split('.')[1];
  if (!payload) return undefined;
  try {
    const json = atob(payload.replace(/-/g, '+').replace(/_/g, '/'));
    const parsed: unknown = JSON.parse(json);
    if (parsed && typeof parsed === 'object' && 'role' in parsed) {
      return String((parsed as { role: unknown }).role);
    }
  } catch {
    // not a JWT
  }
  return undefined;
}

/** True for keys that must never ship in a client: `sb_secret_…` or a non-anon JWT. */
export function isForbiddenKey(key: string): boolean {
  if (key.startsWith('sb_secret_')) return true;
  if (key.startsWith('eyJ')) {
    const role = decodeJwtRole(key);
    return role !== undefined && role !== 'anon';
  }
  return false;
}

export function readPublicConfig(env: Env): PublicConfig {
  const supabaseUrl = env.EXPO_PUBLIC_SUPABASE_URL?.trim();
  const supabaseKey = env.EXPO_PUBLIC_SUPABASE_KEY?.trim();
  if (!supabaseUrl) throw new ConfigError('EXPO_PUBLIC_SUPABASE_URL is not set');
  if (!supabaseKey) throw new ConfigError('EXPO_PUBLIC_SUPABASE_KEY is not set');
  if (!/^https?:\/\//.test(supabaseUrl)) {
    throw new ConfigError('EXPO_PUBLIC_SUPABASE_URL must be an http(s) URL');
  }
  if (isForbiddenKey(supabaseKey)) {
    throw new ConfigError('EXPO_PUBLIC_SUPABASE_KEY is a secret key; use the publishable key');
  }
  return { supabaseUrl, supabaseKey };
}

/**
 * The bundle's env. Expo inlines `process.env.EXPO_PUBLIC_*` only for literal member accesses,
 * so the two names are spelled out here.
 */
export function bundledEnv(): Env {
  return {
    EXPO_PUBLIC_SUPABASE_URL: process.env.EXPO_PUBLIC_SUPABASE_URL,
    EXPO_PUBLIC_SUPABASE_KEY: process.env.EXPO_PUBLIC_SUPABASE_KEY,
  };
}
