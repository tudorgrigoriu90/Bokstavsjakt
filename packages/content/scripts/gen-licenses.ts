// Regenerates docs/LICENSES.md from the content licence metadata (BJ-121).
// Usage: npm run licenses -w @bokstavsjakt/content
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { LICENCE_ENTRIES, renderLicensesMd } from '../src';

const target = join(__dirname, '../../../docs/LICENSES.md');
writeFileSync(target, renderLicensesMd(LICENCE_ENTRIES));
process.stdout.write(`wrote ${target} (${LICENCE_ENTRIES.length} entries)\n`);
