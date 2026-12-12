// Prints a migration with a country's content as SQL (BJ-425, docs/runbooks/add-a-country.md).
// Usage: npm run country-sql -w @bokstavsjakt/content --silent -- <code> <library|seasons|profanity>… --story BJ-xxx
//   > supabase/migrations/<timestamp>_bj_country_<code>_<what>.sql
import { COUNTRY_SQL_KINDS, countryDataMigration, type CountrySqlKind } from '../src/country-sql';

const args = process.argv.slice(2);
const at = args.indexOf('--story');
const story = at === -1 ? undefined : args[at + 1];
const [lang, ...kinds] = args.filter((_, i) => at === -1 || (i !== at && i !== at + 1));
const isKind = (k: string): k is CountrySqlKind =>
  (COUNTRY_SQL_KINDS as readonly string[]).includes(k);
if (lang === undefined || story === undefined || kinds.length === 0 || !kinds.every(isKind)) {
  process.stderr.write(
    `usage: country-sql <code> <${COUNTRY_SQL_KINDS.join('|')}>… --story BJ-xxx\n`,
  );
  process.exit(1);
}
process.stdout.write(countryDataMigration(lang, kinds as CountrySqlKind[], story));
