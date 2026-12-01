import { Client } from 'pg';
import { assertSafeIdentifier, pgConfig } from './config';
import { applyMigrations, applyShims } from './migrate';

/** Runs `fn` with a superuser connection to `database` and always closes it. */
export async function withClient<T>(database: string, fn: (c: Client) => Promise<T>): Promise<T> {
  const client = new Client(pgConfig(database));
  await client.connect();
  try {
    return await fn(client);
  } finally {
    await client.end();
  }
}

const SOURCE_IN_USE = '55006';

/**
 * Creates a database, optionally as a copy of a template. Copying fails while another session
 * is connected to the template, so that case is retried briefly.
 */
export async function createDatabase(
  name: string,
  template?: string,
  attempts = 20,
): Promise<void> {
  const sql =
    `create database ${assertSafeIdentifier(name)}` +
    (template ? ` template ${assertSafeIdentifier(template)}` : '');
  for (let attempt = 1; ; attempt++) {
    try {
      await withClient('postgres', (c) => c.query(sql));
      return;
    } catch (error) {
      if ((error as { code?: string }).code !== SOURCE_IN_USE || attempt >= attempts) throw error;
      await new Promise((resolve) => setTimeout(resolve, 50 * attempt));
    }
  }
}

export async function dropDatabase(name: string): Promise<void> {
  await withClient('postgres', (c) =>
    c.query(`drop database if exists ${assertSafeIdentifier(name)} with (force)`),
  );
}

/** Drops every database whose name starts with `prefix` (left-overs of crashed runs). */
export async function dropDatabasesWithPrefix(prefix: string): Promise<string[]> {
  assertSafeIdentifier(prefix);
  const { rows } = await withClient('postgres', (c) =>
    c.query<{ datname: string }>(
      'select datname from pg_database where starts_with(datname, $1) order by datname',
      [prefix],
    ),
  );
  for (const { datname } of rows) await dropDatabase(datname);
  return rows.map((r) => r.datname);
}

/** Builds a database with all shims and migrations applied, to be copied per test file. */
export async function buildTemplate(
  name: string,
  dirs: { shims: string; migrations: string },
): Promise<void> {
  await dropDatabase(name);
  await createDatabase(name);
  await withClient(name, async (c) => {
    await applyShims(c, dirs.shims);
    await applyMigrations(c, dirs.migrations);
  });
}
