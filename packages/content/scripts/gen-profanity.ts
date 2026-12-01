// Regenerates data/profanity.json (flat term list for the DB track's profanity_terms seed).
// Usage: npm run profanity -w @bokstavsjakt/content
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildProfanityExport } from '../src/profanity';

const dir = join(__dirname, '../data');
mkdirSync(dir, { recursive: true });
const target = join(dir, 'profanity.json');
const data = buildProfanityExport();
writeFileSync(target, JSON.stringify(data, null, 2) + '\n');
process.stdout.write(`wrote ${target} (${data.terms.length} terms)\n`);
