import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { validateBundleMeta, type DictionaryType } from '@bokstavsjakt/content';
import {
  BUNDLE_LANGS,
  buildBundle,
  checkSizeBudget,
  parseSeedList,
  renderSql,
  serializeBundle,
  type BundleLang,
  type DictionaryBundle,
  type SourceList,
  type SourceMeta,
} from './bundle';
import { DICT_INPUTS } from './config';
import { wikidataMeta } from './wikidata';

export const SQL_SEED_PATH = 'supabase/seed/dictionary_entries.sql';
export const bundlePath = (lang: string, dict: string): string =>
  `packages/content/dictionaries/${lang}/${dict}.json`;

export interface BuildOptions {
  /** Directory with `<lang>/sources.json` and `<lang>/<list>.txt`. */
  readonly seedDir: string;
  readonly lang: BundleLang;
  /** Dictionary → seed lists (defaults to the shipped configuration). */
  readonly inputs?: Readonly<Partial<Record<DictionaryType, readonly string[]>>>;
  /** Directory with `<lang>/<dict>.txt` and `<lang>/retrieved.txt` from `fetch-wikidata`. */
  readonly wikidataDir?: string;
  readonly budgetBytes?: number;
}

export interface BuildOutput {
  /** Repository-relative path → file content. */
  readonly files: ReadonlyMap<string, string>;
  readonly bundles: readonly DictionaryBundle[];
  /** Entries removed by the profanity filter, per dictionary. */
  readonly removed: Readonly<Record<string, readonly string[]>>;
  readonly compressedBytes: number;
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

/** Builds every bundle and the SQL seed in memory. Throws on bad data or a blown size budget. */
export function buildAll(options: BuildOptions): BuildOutput {
  const { seedDir, lang, inputs = DICT_INPUTS[lang], wikidataDir, budgetBytes } = options;
  const seedMeta = readSeedMeta(seedDir, lang);
  const files = new Map<string, string>();
  const bundles: DictionaryBundle[] = [];
  const removed: Record<string, readonly string[]> = {};
  const cache = new Map<string, string[]>();
  const seed = (name: string): string[] => {
    let list = cache.get(name);
    if (!list) {
      list = parseSeedList(readFileSync(join(seedDir, lang, `${name}.txt`), 'utf8'));
      cache.set(name, list);
    }
    return list;
  };

  const dicts = (Object.keys(inputs) as DictionaryType[]).sort();
  for (const dict of dicts) {
    const sources: SourceList[] = (inputs[dict] as readonly string[]).map((name) => ({
      meta: listMeta(seedDir, lang, name, seedMeta),
      entries: seed(name),
    }));
    const wikiFile = wikidataDir ? join(wikidataDir, lang, `${dict}.txt`) : null;
    if (wikiFile && existsSync(wikiFile)) {
      const retrieved = readFileSync(join(dirname(wikiFile), 'retrieved.txt'), 'utf8').trim();
      sources.push({
        meta: wikidataMeta(retrieved, lang),
        entries: parseSeedList(readFileSync(wikiFile, 'utf8')),
      });
    }
    const result = buildBundle(lang, dict, sources);
    bundles.push(result.bundle);
    removed[dict] = result.removed;
    files.set(bundlePath(lang, dict), serializeBundle(result.bundle));
  }
  const compressedBytes = checkSizeBudget([...files.values()], budgetBytes);
  files.set(SQL_SEED_PATH, renderSql(bundles));
  return { files, bundles, removed, compressedBytes };
}

/**
 * Every shipped language (BJ-355): the bundles of each, one size budget over all of them and one
 * SQL seed that replaces each language's rows.
 */
export function buildAllLanguages(
  options: Omit<BuildOptions, 'lang' | 'inputs'>,
  inputsByLang: Readonly<
    Partial<Record<BundleLang, Readonly<Partial<Record<DictionaryType, readonly string[]>>>>>
  > = DICT_INPUTS,
): BuildOutput {
  const files = new Map<string, string>();
  const bundles: DictionaryBundle[] = [];
  const removed: Record<string, readonly string[]> = {};
  for (const lang of BUNDLE_LANGS) {
    const inputs = inputsByLang[lang];
    if (!inputs) continue;
    const out = buildAll({ ...options, lang, inputs, budgetBytes: Number.MAX_SAFE_INTEGER });
    for (const [path, content] of out.files) if (path !== SQL_SEED_PATH) files.set(path, content);
    bundles.push(...out.bundles);
    for (const [dict, words] of Object.entries(out.removed)) removed[`${lang}/${dict}`] = words;
  }
  const compressedBytes = checkSizeBudget([...files.values()], options.budgetBytes);
  files.set(SQL_SEED_PATH, renderSql(bundles));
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
