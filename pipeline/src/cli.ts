// Dictionary pipeline CLI (BJ-210).
//   npm run build -w @bokstavsjakt/pipeline                  rebuild bundles + SQL seed from seeds
//   npm run build -w @bokstavsjakt/pipeline -- --check       fail if committed outputs are stale
//   npm run build -w @bokstavsjakt/pipeline -- --with-wikidata   also merge .cache/wikidata
//   npm run fetch:wikidata -w @bokstavsjakt/pipeline         network: refresh .cache/wikidata
//   npm run names -w @bokstavsjakt/pipeline                  first-name lists from their counts files
//   npm run wd-lists -w @bokstavsjakt/pipeline               network: refresh the recorded Wikidata lists
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { DictionaryType } from '@bokstavsjakt/content';
import { BUNDLE_LANGS } from './bundle';
import { NAME_LISTS, namesFromCounts, renderNameList } from './names';
import { QLEVER_ENDPOINT, WD_LISTS, renderWdList, wdListMeta } from './wdlists';
import { buildAllLanguages, staleFiles, writeOutputs } from './run';
import {
  WIKIDATA_CLASSES,
  WIKIDATA_ENDPOINT,
  fetchWikidataLabels,
  parseSparqlLabels,
} from './wikidata';

const root = join(__dirname, '../..');
const seedDir = join(root, 'pipeline/seed');
const wikidataDir = join(root, 'pipeline/.cache/wikidata');
const args = process.argv.slice(2);

async function main(): Promise<void> {
  if (args[0] === 'fetch-wikidata') {
    for (const lang of BUNDLE_LANGS) {
      const dir = join(wikidataDir, lang);
      mkdirSync(dir, { recursive: true });
      for (const dict of Object.keys(WIKIDATA_CLASSES[lang]) as DictionaryType[]) {
        const labels = await fetchWikidataLabels(dict, fetch, lang);
        writeFileSync(join(dir, `${dict}.txt`), labels.join('\n') + '\n');
        process.stdout.write(`wikidata ${lang}/${dict}: ${labels.length} labels\n`);
      }
      writeFileSync(join(dir, 'retrieved.txt'), new Date().toISOString().slice(0, 10) + '\n');
    }
    return;
  }
  if (args[0] === 'wd-lists') {
    const retrieved = new Date().toISOString().slice(0, 10);
    const only = args.slice(1); // optional list names, e.g. `wd-lists wd-sport`
    for (const list of WD_LISTS) {
      const dir = join(seedDir, list.lang);
      if (only.length > 0 && !only.includes(list.list)) continue;
      let labels: string[] | null = null;
      for (let attempt = 1; labels === null; attempt++) {
        try {
          const res = await fetch(
            `${list.taxa === true ? QLEVER_ENDPOINT : WIKIDATA_ENDPOINT}?format=json&query=${encodeURIComponent(list.query)}`,
            {
              headers: {
                Accept: 'application/sparql-results+json',
                'User-Agent': 'Bokstavsjakt-content-pipeline/0.1 (dictionary build)',
              },
            },
          );
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          labels = parseSparqlLabels(await res.json());
        } catch (err) {
          if (attempt >= 3)
            throw new Error(`${list.lang}/${list.list}: ${String(err)}`, { cause: err });
        }
      }
      writeFileSync(join(dir, `${list.list}.txt`), renderWdList(list, labels, retrieved));
      writeFileSync(
        join(dir, `${list.list}.meta.json`),
        JSON.stringify(wdListMeta(list, retrieved), null, 2) + '\n',
      );
      process.stdout.write(`${list.lang}/${list.list}: ${labels.length} labels\n`);
    }
    return;
  }
  if (args[0] === 'names') {
    for (const list of NAME_LISTS) {
      const dir = join(seedDir, list.lang);
      const counts = readFileSync(join(dir, `${list.list}.counts.tsv`), 'utf8');
      const names = namesFromCounts(counts, list.min);
      writeFileSync(join(dir, `${list.list}.txt`), renderNameList(list, names));
      process.stdout.write(`${list.lang}/${list.list}: ${names.length} names\n`);
    }
    return;
  }
  if (args[0] !== 'build')
    throw new Error(
      'usage: cli.ts build [--check] [--with-wikidata] | fetch-wikidata | names | wd-lists',
    );
  const out = buildAllLanguages({
    seedDir,
    ...(args.includes('--with-wikidata') ? { wikidataDir } : {}),
  });
  for (const [dict, words] of Object.entries(out.removed)) {
    if (words.length > 0) process.stdout.write(`filtered ${dict}: ${words.join(', ')}\n`);
  }
  process.stdout.write(
    `${out.bundles.length} bundles, ${out.bundles.reduce((n, b) => n + b.entries.length, 0)} entries, ${out.compressedBytes} bytes gzip\n`,
  );
  if (args.includes('--check')) {
    const stale = staleFiles(root, out.files);
    if (stale.length > 0) throw new Error(`stale outputs (run the build): ${stale.join(', ')}`);
    return;
  }
  writeOutputs(root, out.files);
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
