// BJ-317 · docs/PRIVACY.md must describe the database as it is: every table is listed in "Where
// the data lives" with its record of processing, what deletes it and its export key; the
// retention rules named there are the ones bj.retention_job() runs, and the export keys are the
// ones export_my_data returns.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { openTestDb } from './helpers/testdb';
import type { TestDb } from './helpers/testdb';

let db: TestDb;
beforeAll(async () => {
  db = await openTestDb();
});
afterAll(async () => {
  await db.close();
});

const PRIVACY = readFileSync(join(__dirname, '..', '..', 'docs', 'PRIVACY.md'), 'utf8');

interface Row {
  table: string;
  record: string;
  deletedBy: string[];
  exportKeys: string[];
}

/** Rows of the "Where the data lives" table: | `schema.table` | P# or — | deleted by | export |. */
function whereTheDataLives(): Row[] {
  const section = PRIVACY.split('## Where the data lives')[1]?.split('\n## ')[0] ?? '';
  const ticks = (cell: string) => [...cell.matchAll(/`([^`]+)`/g)].map((m) => m[1] as string);
  return section
    .split('\n')
    .filter((l) => l.startsWith('| `'))
    .map((l) => {
      const [, table = '', record = '', deleted = '', exported = ''] = l.split('|');
      return {
        table: ticks(table)[0] ?? '',
        record: record.trim(),
        deletedBy: ticks(deleted),
        exportKeys: ticks(exported),
      };
    });
}

/** Record ids (P1, P2, …) of the "Records of processing" table. */
function recordIds(): string[] {
  return [...PRIVACY.matchAll(/^\| (P\d+) +\|/gm)].map((m) => m[1] as string);
}

describe('PRIVACY.md matches the schema (BJ-317, LEG-1)', () => {
  it('lists every table of public, admin, auth.users and cron.job_run_details exactly once', async () => {
    const tables = await db.sql<{ t: string }>(
      `select table_schema || '.' || table_name as t from information_schema.tables
        where table_type = 'BASE TABLE'
          and (table_schema in ('public', 'admin') or (table_schema = 'auth' and table_name = 'users')
               or (table_schema = 'cron' and table_name = 'job_run_details'))
        order by 1`,
    );
    const documented = whereTheDataLives().map((r) => r.table);
    expect([...documented].sort()).toEqual(tables.map((r) => r.t));
    expect(new Set(documented).size).toBe(documented.length);
  });

  it('every table with a user id column belongs to a record of processing', async () => {
    const withUsers = await db.sql<{ t: string }>(
      `select distinct c.conrelid::regclass::text as t from pg_constraint c
        where c.contype = 'f' and c.confrelid in ('public.profiles'::regclass, 'auth.users'::regclass)`,
    );
    const rows = new Map(whereTheDataLives().map((r) => [r.table.replace(/^public\./, ''), r]));
    const ids = recordIds();
    for (const { t } of withUsers) {
      expect([t, ids.includes(rows.get(t)?.record ?? '')]).toEqual([t, true]);
    }
    for (const r of whereTheDataLives()) {
      expect([r.table, r.record === '—' || ids.includes(r.record)]).toEqual([r.table, true]);
    }
  });

  it('names exactly the rules of the retention job and the jobs that exist', async () => {
    const [job] = await db.sql<{ r: Record<string, number> }>('select bj.retention_job() as r');
    const rules = Object.keys(job?.r ?? {}).sort();
    const named = new Set(whereTheDataLives().flatMap((r) => r.deletedBy));
    const jobs = [...named].filter((n) => n.startsWith('bj.'));
    expect([...named].filter((n) => !n.startsWith('bj.')).sort()).toEqual(rules);
    const fns = await db.sql<{ f: string }>(
      `select 'bj.' || proname as f from pg_proc where pronamespace = 'bj'::regnamespace`,
    );
    const existing = new Set(fns.map((r) => r.f));
    expect(jobs.filter((j) => !existing.has(j))).toEqual([]);
  });

  it('names exactly the keys export_my_data returns', async () => {
    const uid = await db.createUser();
    const x = await db.rpc<Record<string, unknown>>(uid, 'export_my_data', {});
    const documented = new Set(whereTheDataLives().flatMap((r) => r.exportKeys));
    documented.add('exportedAt');
    expect([...documented].sort()).toEqual(Object.keys(x).sort());
  });
});
