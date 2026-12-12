import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { PROFANITY_LISTS, countryContent, validateBundleMeta } from '@bokstavsjakt/content';
import { getLanguage } from '@bokstavsjakt/game-core';
import {
  BUNDLE_LANGS,
  buildBundle,
  checkSizeBudget,
  parseSeedList,
  pipelineCountry,
  renderSql,
  serializeBundle,
  sqlSeedPath,
  type BundleLang,
  type DictionaryBundle,
  type SourceList,
  type SourceMeta,
} from './bundle';
import { DICT_INPUTS } from './config';
import type { DictInputs } from './country';
import {
  countryMigrations,
  readmePath,
  renderReadme,
  serverFacts,
  type SeedListInfo,
} from './readme';
import { wikidataMeta } from './wikidata';

export const bundlePath = (lang: string, dict: string): string =>
  `packages/content/dictionaries/${lang}/${dict}.json`;

export interface BuildOptions {
  /** Directory with `<lang>/sources.json` and `<lang>/<list>.txt`. */
  readonly seedDir: string;
  readonly lang: BundleLang;
  /** Dictionary → seed lists (defaults to the shipped configuration). */
  readonly inputs?: DictInputs;
  /** Directory with `<lang>/<dict>.txt` and `<lang>/retrieved.txt` from `fetch-wikidata`. */
  readonly wikidataDir?: string;
  readonly budgetBytes?: number;
  /** Ship original spellings (defaults to the country module's `displayForms`). */
  readonly displayForms?: boolean;
}

export interface BuildOutput {
  /** Repository-relative path → file content. */
  readonly files: ReadonlyMap<string, string>;
  readonly bundles: readonly DictionaryBundle[];
  /** Entries removed by the profanity filter, per dictionary. */
  readonly removed: Readonly<Record<string, readonly string[]>>;
  readonly compressedBytes: number;
}

/** One country's build, with the provenance of every input list (for its README). */
export interface CountryBuildOutput extends BuildOutput {
  /** Dictionary → the lists that fed its bundle, in input order. */
  readonly lists: Readonly<Record<string, readonly SeedListInfo[]>>;
}

function readMeta(seedDir: string, lang: string, file: string): SourceMeta {
  const raw: unknown = JSON.parse(readFileSync(join(seedDir, lang, file), 'utf8'));
  const { count: _count, ...meta } = validateBundleMeta(
    { ...(raw as object), count: 0 },
    `seed/${lang}/${file}`,
  );
  return meta;
}

const readSeedMeta = (seedDir: string, lang: string): SourceMeta =>
  readMeta(seedDir, lang, 'sources.json');

/** A list with its own `<name>.meta.json` (another source or licence, BJ-414) uses that. */
function listMeta(seedDir: string, lang: string, name: string, fallback: SourceMeta): SourceMeta {
  return existsSync(join(seedDir, lang, `${name}.meta.json`))
    ? readMeta(seedDir, lang, `${name}.meta.json`)
    : fallback;
}

/**
 * Builds every bundle of one country and its SQL seed in memory. Throws on bad data or a blown
 * size budget.
 */
export function buildAll(options: BuildOptions): CountryBuildOutput {
  const {
    seedDir,
    lang,
    inputs = DICT_INPUTS[lang],
    wikidataDir,
    budgetBytes,
    displayForms = pipelineCountry(lang).displayForms === true,
  } = options;
  const seedMeta = readSeedMeta(seedDir, lang);
  const files = new Map<string, string>();
  const bundles: DictionaryBundle[] = [];
  const removed: Record<string, readonly string[]> = {};
  const lists: Record<string, SeedListInfo[]> = {};
  const cache = new Map<string, string[]>();
  const seed = (name: string): string[] => {
    let list = cache.get(name);
    if (!list) {
      list = parseSeedList(readFileSync(join(seedDir, lang, `${name}.txt`), 'utf8'));
      cache.set(name, list);
    }
    return list;
  };

  const dicts = (Object.keys(inputs) as (keyof DictInputs)[]).sort();
  for (const dict of dicts) {
    const names = inputs[dict] as readonly string[];
    const sources: SourceList[] = names.map((name) => ({
      meta: listMeta(seedDir, lang, name, seedMeta),
      entries: seed(name),
    }));
    const paths = names.map((name) => `pipeline/seed/${lang}/${name}.txt`);
    const wikiFile = wikidataDir ? join(wikidataDir, lang, `${dict}.txt`) : null;
    if (wikiFile && existsSync(wikiFile)) {
      const retrieved = readFileSync(join(dirname(wikiFile), 'retrieved.txt'), 'utf8').trim();
      sources.push({
        meta: wikidataMeta(retrieved, lang),
        entries: parseSeedList(readFileSync(wikiFile, 'utf8')),
      });
      paths.push(`pipeline/.cache/wikidata/${lang}/${dict}.txt`);
    }
    lists[dict] = sources.map((source, i) => ({
      file: paths[i] as string,
      meta: source.meta,
      count: source.entries.length,
    }));
    const result = buildBundle(lang, dict, sources, undefined, { displayForms });
    bundles.push(result.bundle);
    removed[dict] = result.removed;
    files.set(bundlePath(lang, dict), serializeBundle(result.bundle));
  }
  const compressedBytes = checkSizeBudget([...files.values()], budgetBytes);
  files.set(sqlSeedPath(lang), renderSql(bundles));
  return { files, bundles, removed, compressedBytes, lists };
}

export interface BuildAllOptions extends Omit<BuildOptions, 'lang' | 'inputs'> {
  /**
   * `supabase/migrations`: its files named `*_bj_country_<code>_*` are listed in the country's
   * README. Without it only the migrations the country module names are.
   */
  readonly migrationsDir?: string;
}

/**
 * Every shipped country (BJ-355, BJ-425): the bundles of each, one size budget over all of them,
 * and per country its own SQL seed (replacing only that country's rows) and data-source README.
 * Nothing a country writes is shared with another country.
 */
export function buildAllLanguages(
  options: BuildAllOptions,
  inputsByLang: Readonly<Partial<Record<BundleLang, DictInputs>>> = DICT_INPUTS,
): BuildOutput {
  const { migrationsDir, ...buildOptions } = options;
  const files = new Map<string, string>();
  const perCountry = new Map<string, string>();
  const bundles: DictionaryBundle[] = [];
  const removed: Record<string, readonly string[]> = {};
  for (const lang of BUNDLE_LANGS) {
    const inputs = inputsByLang[lang];
    if (!inputs) continue;
    const out = buildAll({ ...buildOptions, lang, inputs, budgetBytes: Number.MAX_SAFE_INTEGER });
    const seed = sqlSeedPath(lang);
    for (const [path, content] of out.files)
      (path === seed ? perCountry : files).set(path, content);
    perCountry.set(
      readmePath(lang),
      renderReadme({
        lang,
        countryName: getLanguage(lang).nameEn,
        country: pipelineCountry(lang),
        bundles: out.bundles,
        lists: out.lists,
        migrations: migrationsDir === undefined ? [] : countryMigrations(migrationsDir, lang),
        // Every pipeline country has a content module and a profanity list (runbook story 2).
        serverFacts: serverFacts(countryContent(lang), PROFANITY_LISTS[lang]),
      }),
    );
    bundles.push(...out.bundles);
    for (const [dict, words] of Object.entries(out.removed)) removed[`${lang}/${dict}`] = words;
  }
  // The budget is for what ships in the app: the bundles.
  const compressedBytes = checkSizeBudget([...files.values()], options.budgetBytes);
  for (const [path, content] of perCountry) files.set(path, content);
  return { files, bundles, removed, compressedBytes };
}

export function writeOutputs(root: string, files: ReadonlyMap<string, string>): void {
  for (const [path, content] of files) {
    const target = join(root, path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content);
  }
}

/** Paths whose committed content differs from a fresh build (used by tests and `build --check`). */
export function staleFiles(root: string, files: ReadonlyMap<string, string>): string[] {
  return [...files]
    .filter(([path, content]) => {
      const target = join(root, path);
      return !existsSync(target) || readFileSync(target, 'utf8') !== content;
    })
    .map(([path]) => path);
}
