import { dropDatabasesWithPrefix } from './helpers/databases';

/** Drops this run's template and any per-file database a crashed test left behind. */
export default async function globalTeardown(): Promise<void> {
  const template = process.env.BJ_TEMPLATE_DB;
  if (!template) return;
  await dropDatabasesWithPrefix(template.replace(/^bj_tpl_/, 'bj_t_'));
  await dropDatabasesWithPrefix(template);
}
