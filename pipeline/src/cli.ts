// Dictionary pipeline CLI (BJ-210).
//   npm run build -w @bokstavsjakt/pipeline                  rebuild the bundles and, per country,
//                                                            its SQL seed and README from the seeds
//   npm run build -w @bokstavsjakt/pipeline -- --check       fail if committed outputs are stale
//   npm run build -w @bokstavsjakt/pipeline -- --with-wikidata   also merge .cache/wikidata
//   npm run fetch:wikidata -w @bokstavsjakt/pipeline         network: refresh .cache/wikidata
//   npm run names -w @bokstavsjakt/pipeline                  first-name lists from their counts files
//   npm run wd-lists -w @bokstavsjakt/pipeline               network: refresh the recorded Wikidata lists
//   npm run import -w @bokstavsjakt/pipeline -- pl --from <dir> [--fetch]
//                                                            seed lists from publishers' files in <dir>
//                                                            (--fetch: download the API files first)
//   npm run file-lists -w @bokstavsjakt/pipeline -- <code> --raw <dir>   seed lists from downloaded files
//   npm run wikt-lists -w @bokstavsjakt/pipeline             network: refresh the recorded Wiktionary lists
//   npm run profanity-list -w @bokstavsjakt/pipeline -- <code>  profanity list from recorded candidates
//   npm run source-import -w @bokstavsjakt/pipeline          network: lists from official files and APIs
//                                                            (cached in pipeline/.cache/sources)
// `names`, `wd-lists`, `wikt-lists` and `source-import` take optional names after `--`: a country (`pl`), a list (`wd-sport`) or
// both (`pl/wd-sport`). Countries are the modules in src/countries (BJ-425).
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { getLanguage, normalize } from '@bokstavsjakt/game-core';
import { BUNDLE_LANGS, parseSeedList, pipelineCountry, type BundleLang } from './bundle';
import { buildProfanityList, singleWords } from './profanity';
import { selectLists } from './country';
import { IMPORTS, downloadApiFiles, runImport } from './importers';
import { FILE_LISTS, fileListNames, renderFileList, type FileReader, type Row } from './files';
import { SOURCE_IMPORTS, cachedDownloader, runImport as runSourceImport } from './source-imports';
import { NAME_LISTS, namesFromCounts, renderNameList } from './names';
import { WD_LISTS, recordWdList } from './wdlists';
import { buildAllLanguages, staleFiles, writeOutputs } from './run';
import { WIKIDATA_CLASSES, fetchWikidataLabels } from './wikidata';
import { WIKT_LISTS, recordWiktList, replayFetch } from './wiktionary';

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
    const at = args.indexOf('--from');
    const from = at === -1 ? undefined : args[at + 1];
    if (from === undefined)
      throw new Error('usage: cli.ts import [country|list…] --from <dir> [--fetch]');
    const only = args.slice(1).filter((a, i) => !a.startsWith('--') && args[i] !== '--from');
    const lists = selectLists(IMPORTS, only);
    if (args.includes('--fetch')) {
      for (const name of await downloadApiFiles(lists, from, fetch, {})) {
        process.stdout.write(`downloaded ${join(from, name)}\n`);
      }
    }
    for (const list of lists) {
      const out = runImport(list, from);
      const dir = join(seedDir, list.lang);
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, out.file), out.text);
      writeFileSync(join(dir, `${list.list}.meta.json`), JSON.stringify(out.meta, null, 2) + '\n');
      process.stdout.write(`${list.lang}/${out.file}\n`);
    }
    return;
  }
  if (args[0] === 'file-lists') {
    // Optional countries or list names, then `--raw <dir>`: the downloaded files (see files.ts).
    const at = args.indexOf('--raw');
    const raw = at > 0 ? args[at + 1] : undefined;
    if (raw === undefined) throw new Error('usage: cli.ts file-lists [country|list…] --raw <dir>');
    const only = args.slice(1).filter((_, i) => i + 1 !== at && i + 1 !== at + 1);
    for (const list of selectLists(FILE_LISTS, only)) {
      const dir = join(seedDir, list.lang);
      mkdirSync(dir, { recursive: true });
      const reader: FileReader = {
        text: (file) => readFileSync(join(raw, file), 'utf8'),
        sqlite: (file, table, columns) => {
          const db = new DatabaseSync(join(raw, file), { readOnly: true });
          try {
            const cols = columns.map((c) => `"${c.replace(/"/g, '""')}"`).join(', ');
            return db.prepare(`select ${cols} from "${table.replace(/"/g, '""')}"`).all() as Row[];
          } finally {
            db.close();
          }
        },
        seed: (name) => parseSeedList(readFileSync(join(dir, `${name}.txt`), 'utf8')),
      };
      const names = fileListNames(list, reader);
      writeFileSync(join(dir, `${list.list}.txt`), renderFileList(list, names));
      writeFileSync(join(dir, `${list.list}.meta.json`), JSON.stringify(list.meta, null, 2) + '\n');
      process.stdout.write(`${list.lang}/${list.list}: ${names.length} names\n`);
    }
    return;
  }
  if (args[0] === 'wikt-lists') {
    // `--replay <dir> <date>`: walk saved API responses (<dir>/<list without "wikt-">.json, as
    // [{ category, response }]) instead of the network, e.g. while the API answers HTTP 429.
    const at = args.indexOf('--replay');
    const replayDir = at > 0 ? args[at + 1] : undefined;
    const retrieved = at > 0 ? (args[at + 2] as string) : new Date().toISOString().slice(0, 10);
    const names = at > 0 ? args.slice(1, at) : args.slice(1);
    for (const list of selectLists(WIKT_LISTS, names)) {
      const dir = join(seedDir, list.lang);
      mkdirSync(dir, { recursive: true });
      const saved =
        replayDir === undefined
          ? undefined
          : join(replayDir, `${list.list.replace(/^wikt-/, '')}.json`);
      const source =
        saved === undefined
          ? fetch
          : replayFetch(JSON.parse(readFileSync(saved, 'utf8')) as unknown[]);
      const recorded = await recordWiktList(list, retrieved, source, {
        attempts: saved === undefined ? 10 : 1,
        delayMs: saved === undefined ? 2000 : 0,
      });
      const lines = recorded.text.split('\n');
      if (saved !== undefined) {
        lines.splice(
          1,
          0,
          `# Walked from the API responses saved on ${retrieved} (the live API answered HTTP 429); the same command without --replay records it again.`,
        );
      }
      writeFileSync(join(dir, `${list.list}.txt`), lines.join('\n'));
      writeFileSync(
        join(dir, `${list.list}.meta.json`),
        JSON.stringify(recorded.meta, null, 2) + '\n',
      );
      process.stdout.write(`${list.lang}/${list.list}: ${recorded.pages} pages\n`);
    }
    return;
  }
  if (args[0] === 'profanity-list') {
    const lang = args[1] as BundleLang;
    const country = pipelineCountry(lang);
    const lists = WIKT_LISTS.filter((l) => l.lang === lang && l.use === 'profanity');
    if (lists.length === 0 || country.profanityPolicy === undefined) {
      throw new Error(`${lang}: no profanity candidates (wiktLists with use: 'profanity')`);
    }
    const dir = join(seedDir, lang);
    const candidates = [
      ...new Set(
        lists.flatMap((l) =>
          singleWords(readFileSync(join(dir, `${l.list}.txt`), 'utf8'), l.script),
        ),
      ),
    ];
    const retrieved = lists
      .map(
        (l) =>
          (
            JSON.parse(readFileSync(join(dir, `${l.list}.meta.json`), 'utf8')) as {
              retrieved: string;
            }
          ).retrieved,
      )
      .sort()
      .at(-1) as string;
    const dictDir = join(root, 'packages/content/dictionaries', lang);
    const dictionaryWords = new Set(
      readdirSync(dictDir).flatMap((file) =>
        (
          JSON.parse(readFileSync(join(dictDir, file), 'utf8')) as { entries: string[] }
        ).entries.flatMap((e) => e.split(' ')),
      ),
    );
    const built = buildProfanityList({
      lang,
      locale: getLanguage(lang).locale,
      candidates,
      dictionaryWords,
      fold: (w) => normalize(w, lang),
      meta: {
        source: country.serverData.profanity.source,
        licence: country.serverData.profanity.licence,
        url: `https://${lang}.wiktionary.org`,
        retrieved,
      },
      policy: country.profanityPolicy,
      allow: Object.keys(country.profanityAllow ?? {}),
    });
    const out = join(root, 'packages/content/profanity', `${lang}.json`);
    writeFileSync(out, JSON.stringify(built.list, null, 2) + '\n');
    process.stdout.write(
      `${lang}: ${candidates.length} candidates, ${built.kept.length} kept, ${built.list.terms.length} terms; left out (dictionary words): ${built.dropped.join(', ')}; allowed: ${built.allowed.join(', ')}\n`,
    );
    return;
  }
  if (args[0] === 'source-import') {
    const today = new Date().toISOString().slice(0, 10);
    // Optional countries or list names, e.g. `source-import hu` or `source-import hu/telepules` (BJ-439).
    for (const imp of selectLists(SOURCE_IMPORTS, args.slice(1))) {
      const dir = join(seedDir, imp.lang);
      mkdirSync(dir, { recursive: true });
      const downloader = cachedDownloader({
        dir: join(root, 'pipeline/.cache/sources', imp.lang),
        fetchImpl: fetch,
        today,
      });
      const imported = await runSourceImport(imp, downloader, seedDir);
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
      'usage: cli.ts build [--check] [--with-wikidata] | fetch-wikidata | import [country|list…] --from <dir> [--fetch] | names [country|list…] | wd-lists [country|list…] | file-lists [country|list…] --raw <dir> | wikt-lists [country|list…] | profanity-list <code> | source-import [country|list…]',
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
