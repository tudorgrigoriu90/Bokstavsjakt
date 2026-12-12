// Downloads every ESCO occupation with its Greek labels through the public ESCO API, the way
// BJ-414/BJ-420 did for ro/sv (search, language=el, type=occupation, full=true).
// NOTE: the API's `offset` is a PAGE index (offset=1 with limit=50 is rows 50-99), not a row offset.
// Raw pages are stored unmodified but gzip-compressed: raw/esco/search-el-page-<n>.json.gz
// Usage: node scripts/esco-fetch.mjs <elDir>
import { writeFileSync, existsSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';
const out = join(process.argv[2], 'raw', 'esco');
const BASE =
  'https://ec.europa.eu/esco/api/search?language=el&type=occupation&full=true&selectedVersion=v1.2.0';
const LIMIT = 50;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let total = Infinity;
for (let offset = 0; offset * LIMIT < total; offset += 1) {
  const file = join(out, `search-el-page-${String(offset).padStart(3, '0')}.json.gz`);
  const url = `${BASE}&limit=${LIMIT}&offset=${offset}`;
  let text = null;
  for (let attempt = 1; attempt <= 4 && text === null; attempt++) {
    try {
      const res = await fetch(url, {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'wordgame-content-research/0.1 (dictionary build)',
        },
      });
      const body = await res.text();
      if (res.ok) text = body;
      else {
        console.log(`offset ${offset}: HTTP ${res.status} (attempt ${attempt})`);
        await sleep(4000 * attempt);
      }
    } catch (e) {
      console.log(`offset ${offset}: ${e} (attempt ${attempt})`);
      await sleep(4000 * attempt);
    }
  }
  if (text === null) {
    console.log(`offset ${offset}: FAILED, page skipped`);
    if (total === Infinity) throw new Error('first page failed');
    continue;
  }
  const j = JSON.parse(text);
  total = j.total;
  if (!existsSync(file)) writeFileSync(file, gzipSync(Buffer.from(text, 'utf8'), { level: 9 }));
  console.log(
    `page ${offset} (limit ${LIMIT}) of ${total} rows: ${j._embedded.results.length} results, ${text.length} bytes`,
  );
  await sleep(700);
}
