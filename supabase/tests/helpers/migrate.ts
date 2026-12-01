import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { ClientBase } from 'pg';

/** Supabase CLI naming convention: `<YYYYMMDDHHMMSS>_<name>.sql`. */
const MIGRATION_FILE = /^(\d{14})_([a-z0-9_]+)\.sql$/;

export interface Migration {
  version: string;
  name: string;
  path: string;
}

/** Lists the migrations of a directory in apply order, rejecting badly named files. */
export function listMigrations(dir: string): Migration[] {
  return readdirSync(dir)
    .filter((f) => f.endsWith('.sql'))
    .sort()
    .map((file) => {
      const match = MIGRATION_FILE.exec(file);
      if (!match)
        throw new Error(`migration file name must be <YYYYMMDDHHMMSS>_<name>.sql: ${file}`);
      return { version: match[1] as string, name: match[2] as string, path: join(dir, file) };
    });
}

/** Runs every shim file (`NN_name.sql`) of a directory in order. Shims are idempotent. */
export async function applyShims(client: ClientBase, dir: string): Promise<string[]> {
  const files = readdirSync(dir)
    .filter((f) => f.endsWith('.sql'))
    .sort();
  for (const file of files) await client.query(readFileSync(join(dir, file), 'utf8'));
  return files;
}

/**
 * Applies the migrations that are not yet recorded, each in its own transaction, and records
 * them in `supabase_migrations.schema_migrations` like the Supabase CLI does. Returns the
 * versions applied by this call, so a re-run on the same database returns [].
 */
export async function applyMigrations(client: ClientBase, dir: string): Promise<string[]> {
  await client.query(`
    create schema if not exists supabase_migrations;
    create table if not exists supabase_migrations.schema_migrations (
      version text primary key,
      name text,
      statements text[]
    );`);
  const { rows } = await client.query<{ version: string }>(
    'select version from supabase_migrations.schema_migrations',
  );
  const done = new Set(rows.map((r) => r.version));
  const applied: string[] = [];
  for (const m of listMigrations(dir)) {
    if (done.has(m.version)) continue;
    const sql = readFileSync(m.path, 'utf8');
    await client.query('begin');
    try {
      await client.query(sql);
      await client.query(
        'insert into supabase_migrations.schema_migrations (version, name, statements) values ($1, $2, $3)',
        [m.version, m.name, [sql]],
      );
      await client.query('commit');
    } catch (error) {
      await client.query('rollback');
      throw new Error(`migration ${m.version}_${m.name} failed: ${(error as Error).message}`, {
        cause: error,
      });
    }
    applied.push(m.version);
  }
  return applied;
}
