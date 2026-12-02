// Regenerates test-vectors/dictionary-lookup.json (TS ⇄ SQL parity cases, BJ-211).
// Usage: npm run vectors -w @bokstavsjakt/content
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildDictionaryVectors, renderDictionaryVectors } from '../src/dictionary-vectors';

const target = join(__dirname, '../test-vectors/dictionary-lookup.json');
const vectors = buildDictionaryVectors();
writeFileSync(target, renderDictionaryVectors(vectors));
process.stdout.write(`wrote ${target} (${vectors.length} cases)\n`);
