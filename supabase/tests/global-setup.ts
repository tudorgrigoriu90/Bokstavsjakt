import { randomBytes } from 'node:crypto';
import { MIGRATIONS_DIR, SHIMS_DIR } from './helpers/config';
import { buildTemplate } from './helpers/databases';

/**
 * Builds the migrated template database once per Jest run; every test file then copies it
 * (`openTestDb`), which is much faster than applying the migrations per file.
 */
export default async function globalSetup(): Promise<void> {
  const name = `bj_tpl_${randomBytes(5).toString('hex')}`;
  await buildTemplate(name, { shims: SHIMS_DIR, migrations: MIGRATIONS_DIR });
  process.env.BJ_TEMPLATE_DB = name;
}
