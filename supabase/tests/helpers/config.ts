import type { ClientConfig } from 'pg';
import { join } from 'node:path';

/** Root of the `supabase/` workspace. */
export const SUPABASE_DIR = join(__dirname, '..', '..');
export const MIGRATIONS_DIR = join(SUPABASE_DIR, 'migrations');
export const SHIMS_DIR = join(SUPABASE_DIR, 'tests', 'shims');

/**
 * Connection settings for the throw-away test server. Reads the standard libpq variables that
 * CI sets (PGHOST, PGPORT, PGUSER, PGPASSWORD) with the local defaults from CLAUDE.md.
 */
export function pgConfig(database: string, env: NodeJS.ProcessEnv = process.env): ClientConfig {
  return {
    host: env.PGHOST ?? 'localhost',
    port: Number(env.PGPORT ?? 5432),
    user: env.PGUSER ?? 'postgres',
    password: env.PGPASSWORD ?? 'postgres',
    database,
  };
}

/** Database names are built from these, so only safe identifier characters are allowed. */
export function assertSafeIdentifier(name: string): string {
  if (!/^[a-z_][a-z0-9_]{0,62}$/.test(name)) throw new Error(`unsafe database name: ${name}`);
  return name;
}
