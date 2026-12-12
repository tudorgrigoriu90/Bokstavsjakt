// Dictionary pipeline CLI (BJ-210).
//   npm run build -w @bokstavsjakt/pipeline                  rebuild the bundles and, per country,
//                                                            its SQL seed and README from the seeds
//   npm run build -w @bokstavsjakt/pipeline -- --check       fail if committed outputs are stale
//   npm run build -w @bokstavsjakt/pipeline -- --with-wikidata   also merge .cache/wikidata
//   npm run fetch:wikidata -w @bokstavsjakt/pipeline         network: refresh .cache/wikidata
//   npm run names -w @bokstavsjakt/pipeline                  first-name lists from their counts files
//   npm run wd-lists -w @bokstavsjakt/pipeline               network: refresh the recorded Wikidata lists
//   npm run import -w @bokstavsjakt/pipeline                 network: lists from official files and APIs
//                                                            (cached in pipeline/.cache/sources)
// `names`, `wd-lists` and `import` take optional names after `--`: a country (`pl`), a list (`wd-sport`) or
// both (`pl/wd-sport`). Countries are the modules in src/countries (BJ-425).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { BUNDLE_LANGS } from './bundle';
import { selectLists } from './country';
import { IMPORT_LISTS, cachedDownloader, runImport } from './imports';
import { NAME_LISTS, namesFromCounts, renderNameList } from './names';
import { WD_LISTS, recordWdList } from './wdlists';
import { buildAllLanguages, staleFiles, writeOutputs } from './run';
import { WIKIDATA_CLASSES, fetchWikidataLabels } from './wikidata';

const root = join(__dirname, '../..');
const seedDir = join(root, 'pipeline/seed');
const wikidataDir = join(root, 'pipeline/.cache/wikidata');
const args = process.argv.slice(2);

async function main(): Promise<void> {
  if (args[0] === 'fetch-wikidata') {
    for (const lang of BUNDLE_LANGS) {
      const dir = join(wikidataDir, lang);
      mkdirSync(dir, { recursive: true });
      for (const dict of Object.keys(WIKIDATA_CLASSES[lang])) {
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
    // Optional countries or list names, e.g. `wd-lists pl` or `wd-lists ro/wd-sport`.
    for (const list of selectLists(WD_LISTS, args.slice(1))) {
      const dir = join(seedDir, list.lang);
      mkdirSync(dir, { recursive: true }); // a new country's first list
      // Busy endpoints (HTTP 429) are retried with back-off; see recordWdList.
      const recorded = await recordWdList(list, retrieved, fetch);
      writeFileSync(join(dir, `${list.list}.txt`), recorded.text);
      writeFileSync(
        join(dir, `${list.list}.meta.json`),
        JSON.stringify(recorded.meta, null, 2) + '\n',
      );
      process.stdout.write(
        `${list.lang}/${list.list}: ${recorded.labels} labels from ${recorded.endpoint}\n`,
      );
    }
    return;
  }
  if (args[0] === 'import') {
    const today = new Date().toISOString().slice(0, 10);
    // Optional countries or list names, e.g. `import hu` or `import hu/telepules` (BJ-439).
    for (const imp of selectLists(IMPORT_LISTS, args.slice(1))) {
      const dir = join(seedDir, imp.lang);
      mkdirSync(dir, { recursive: true });
      const downloader = cachedDownloader({
        dir: join(root, 'pipeline/.cache/sources', imp.lang),
        fetchImpl: fetch,
        today,
      });
      const imported = await runImport(imp, downloader, seedDir);
      writeFileSync(join(dir, `${imp.list}.txt`), imported.text);
      writeFileSync(
        join(dir, `${imp.list}.meta.json`),
        JSON.stringify(imported.meta, null, 2) + '\n',
      );
      process.stdout.write(`${imp.lang}/${imp.list}: ${imported.entries} entries\n`);
    }
    return;
  }
  if (args[0] === 'names') {
    for (const list of selectLists(NAME_LISTS, args.slice(1))) {
      const dir = join(seedDir, list.lang);
      const counts = readFileSync(join(dir, `${list.list}.counts.tsv`), 'utf8');
      const names = namesFromCounts(counts, list.min, list.script);
      writeFileSync(join(dir, `${list.list}.txt`), renderNameList(list, names));
      process.stdout.write(`${list.lang}/${list.list}: ${names.length} names\n`);
    }
    return;
  }
  if (args[0] !== 'build')
    throw new Error(
      'usage: cli.ts build [--check] [--with-wikidata] | fetch-wikidata | names [country|list…] | wd-lists [country|list…] | import [country|list…]',
    );
  const out = buildAllLanguages({
    seedDir,
    migrationsDir: join(root, 'supabase/migrations'),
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
