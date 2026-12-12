import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import {
  LICENCES,
  LicenceError,
  containsProfanity,
  licenceLabel,
  validateBundleMeta,
  type BundleMeta,
  type LicenceRegistry,
} from '@bokstavsjakt/content';
import { getLanguage, normalize } from '@bokstavsjakt/game-core';
import { BUNDLE_LANGS as LANGS, PIPELINE_COUNTRIES } from './countries/index.gen';
import type { DictId, PipelineCountry } from './country';

/** Bump when the bundle shape changes; the app refuses unknown formats. */
export const BUNDLE_FORMAT = 1;

/** CNT-4 / NFR-PERF-5: all dictionaries together, gzip-compressed as they ship in the AAB. */
export const SIZE_BUDGET_BYTES = 6 * 1024 * 1024;

/** A country with a pipeline module, `countries/<code>.ts` (the list is generated, BJ-425). */
export type BundleLang = (typeof LANGS)[number];

/** Countries with shipped dictionaries, in build (registry) order. */
export const BUNDLE_LANGS: readonly BundleLang[] = LANGS;

const COUNTRIES: Readonly<Record<BundleLang, PipelineCountry>> = PIPELINE_COUNTRIES;

/** What the pipeline knows about a country: its module `countries/<code>.ts`. */
export const pipelineCountry = (lang: BundleLang): PipelineCountry => COUNTRIES[lang];

/** One value per country, e.g. its dictionary inputs. */
export function perCountry<T>(
  pick: (country: PipelineCountry, lang: BundleLang) => T,
): Readonly<Record<BundleLang, T>> {
  return Object.fromEntries(
    BUNDLE_LANGS.map((lang) => [lang, pick(COUNTRIES[lang], lang)]),
  ) as Record<BundleLang, T>;
}

export interface DictionaryBundle {
  readonly format: typeof BUNDLE_FORMAT;
  readonly lang: BundleLang;
  readonly dict: DictId;
  /** Content hash of the entries: changes iff the data changes. */
  readonly version: string;
  readonly meta: BundleMeta;
  /** Normalised (game-core `normalize`) entries, deduplicated and sorted by code point. */
  readonly entries: readonly string[];
  /**
   * Only for a country with `displayForms`: normalised entry → its first spelling in the inputs,
   * for the entries whose lower-cased spelling differs from the entry (folded accents).
   */
  readonly display?: Readonly<Record<string, string>>;
}

/** What a build may add besides the entries. */
export interface BundleOptions {
  /** Keep original spellings (`DictionaryBundle.display`); see `PipelineCountry.displayForms`. */
  readonly displayForms?: boolean;
}

/** Provenance of one input list; `count` is computed by the build. */
export type SourceMeta = Omit<BundleMeta, 'count'>;

export interface SourceList {
  readonly meta: SourceMeta;
  readonly entries: readonly string[];
}

/** One entry per line; blank lines and lines starting with `#` are ignored. */
export function parseSeedList(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== '' && !line.startsWith('#'));
}

const byCodePoint = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/**
 * How licences combine in one bundle: the highest rank present wins. CC0 and the project's own
 * work join CC BY, and CC BY joins CC BY-SA (a CC BY-SA bundle may hold CC BY material; never the
 * other way round). A licence a country defines ranks like its `mergesLike`. A licence that is
 * not in the table (fonts, software, `mergesLike: null`) is never merged with another one.
 */
const MERGE_RANK: Readonly<Record<string, number>> = {
  'CC0-1.0': 0,
  'LicenseRef-Original': 1,
  'CC-BY-4.0': 2,
  'CC-BY-SA-4.0': 3,
};

const CC0 = 'CC0-1.0';

function mergeRank(licence: string, registry: LicenceRegistry): number {
  const like = registry.definition(licence)?.mergesLike ?? licence;
  return Object.hasOwn(MERGE_RANK, like) ? (MERGE_RANK[like] as number) : Infinity;
}

/** The licences left once CC0 has joined the others, and the one the bundle carries. */
function mergeLicences(
  sources: readonly SourceList[],
  where: string,
  registry: LicenceRegistry,
): { readonly licence: string; readonly mixed: boolean } {
  // CC0 material may be shipped under any licence, so it joins whatever else is there (BJ-414).
  const all = [...new Set(sources.map((s) => s.meta.licence))];
  const rest = all.length > 1 ? all.filter((l) => l !== CC0) : all;
  if (rest.length === 1) return { licence: rest[0] as string, mixed: false };
  const ranks = rest.map((l) => mergeRank(l, registry));
  const top = Math.max(...ranks);
  const winners = rest.filter((_, i) => ranks[i] === top);
  if (top === Infinity || winners.length !== 1) {
    throw new LicenceError(
      `${where}: inputs cannot be merged into one licence, got ${rest.join(', ')}`,
    );
  }
  return { licence: winners[0] as string, mixed: true };
}

function mergeMeta(
  sources: readonly SourceList[],
  where: string,
  registry: LicenceRegistry,
): SourceMeta {
  const { licence, mixed } = mergeLicences(sources, where, registry);
  // What needs credit: everything but CC0 parts (those need no link), unless all of it is CC0.
  const credited = sources.filter((s) => licence === CC0 || s.meta.licence !== CC0);
  const urls = [...new Set(credited.map((s) => s.meta.url))];
  // Under one licence the bundle's licence and URL say it all. When licences were merged, every
  // source is credited with its own licence and link.
  const credit = ({ meta }: SourceList): string =>
    mixed && meta.licence !== CC0
      ? `${meta.source} (${[licenceLabel(meta.licence, registry), meta.url].filter((x) => x !== null).join(', ')})`
      : meta.source;
  return {
    source: [...new Set(sources.map(credit))].join('; '),
    licence,
    url: urls.length === 1 ? (urls[0] as string | null) : null,
    retrieved: sources.map((s) => s.meta.retrieved).sort(byCodePoint)[sources.length - 1] as string,
  };
}

export interface BuildResult {
  readonly bundle: DictionaryBundle;
  /** Entries dropped by the profanity / sensitive-term filter (CNT-5). */
  readonly removed: readonly string[];
}

/** Builds one bundle. Pure and deterministic: same input → byte-identical output. */
export function buildBundle(
  lang: BundleLang,
  dict: DictId,
  sources: readonly SourceList[],
  registry: LicenceRegistry = LICENCES,
  options: BundleOptions = {},
): BuildResult {
  const where = `${lang}/${dict}`;
  if (sources.length === 0) throw new Error(`${where}: no input lists`);
  const meta = mergeMeta(sources, where, registry);
  const { locale } = getLanguage(lang);
  const kept = new Set<string>();
  const removed = new Set<string>();
  const spelling = new Map<string, string>();
  for (const raw of sources.flatMap((s) => s.entries)) {
    const entry = normalize(raw, lang);
    if (entry === '') continue;
    if (containsProfanity(entry, lang)) removed.add(entry);
    else kept.add(entry);
    const original = raw.normalize('NFC').replace(/\s+/gu, ' ').trim();
    if (!spelling.has(entry) && original.toLocaleLowerCase(locale) !== entry) {
      spelling.set(entry, original);
    }
  }
  const entries = [...kept].sort(byCodePoint);
  if (entries.length === 0) throw new Error(`${where}: bundle is empty`);
  const display =
    options.displayForms === true
      ? Object.fromEntries(
          entries.flatMap((e) => {
            const original = spelling.get(e);
            return original === undefined ? [] : [[e, original] as const];
          }),
        )
      : undefined;
  const version = createHash('sha256')
    .update(JSON.stringify([BUNDLE_FORMAT, lang, dict, entries, ...(display ? [display] : [])]))
    .digest('hex')
    .slice(0, 12);
  const bundle: DictionaryBundle = {
    format: BUNDLE_FORMAT,
    lang,
    dict,
    version,
    meta: validateBundleMeta({ ...meta, count: entries.length }, where, registry),
    entries,
    ...(display ? { display } : {}),
  };
  return { bundle, removed: [...removed].sort(byCodePoint) };
}

/** Minified JSON plus a trailing newline. */
export function serializeBundle(bundle: DictionaryBundle): string {
  return JSON.stringify(bundle) + '\n';
}

export function gzipSize(text: string): number {
  return gzipSync(Buffer.from(text, 'utf8'), { level: 9 }).length;
}

/** Throws when the compressed total exceeds the budget (the build must fail, CNT-4). */
export function checkSizeBudget(serialized: readonly string[], budget = SIZE_BUDGET_BYTES): number {
  const total = serialized.reduce((sum, text) => sum + gzipSize(text), 0);
  if (total > budget) {
    throw new Error(`dictionaries are ${total} bytes compressed, over the ${budget} byte budget`);
  }
  return total;
}

const sqlString = (s: string): string => `'${s.replace(/'/g, "''")}'`;

/** The SQL seed of one country; every country has its own file, so countries never share one. */
export const sqlSeedPath = (lang: string): string => `supabase/seed/${lang}/dictionary_entries.sql`;

/**
 * `supabase/seed/<code>/dictionary_entries.sql`: one transaction that replaces the rows of the
 * bundles' countries (the build passes one country's bundles) with the bundles' entries.
 */
export function renderSql(bundles: readonly DictionaryBundle[]): string {
  const langs = [...new Set(bundles.map((b) => b.lang))].sort(byCodePoint);
  const out = [
    `-- Generated by \`npm run build -w @bokstavsjakt/pipeline\` from packages/content/dictionaries/${langs.join(', ')}.`,
    '-- Do not edit. Loads the same bundles the app ships (CNT-2, BJ-211).',
    'begin;',
    ...langs.map((l) => `delete from public.dictionary_entries where lang = ${sqlString(l)};`),
  ];
  for (const b of bundles) {
    out.push(
      `-- ${b.lang}/${b.dict} v${b.version} (${b.entries.length})`,
      'insert into public.dictionary_entries (lang, dict, normalized) values',
      b.entries
        .map((e) => `  (${sqlString(b.lang)}, ${sqlString(b.dict)}, ${sqlString(e)})`)
        .join(',\n') + ';',
    );
  }
  out.push('commit;');
  return out.join('\n') + '\n';
}
