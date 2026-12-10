import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import {
  LicenceError,
  containsProfanity,
  validateBundleMeta,
  type BundleMeta,
  type DictionaryType,
} from '@bokstavsjakt/content';
import { normalize } from '@bokstavsjakt/game-core';

/** Bump when the bundle shape changes; the app refuses unknown formats. */
export const BUNDLE_FORMAT = 1;

/** CNT-4 / NFR-PERF-5: all dictionaries together, gzip-compressed as they ship in the AAB. */
export const SIZE_BUDGET_BYTES = 6 * 1024 * 1024;

export type BundleLang = 'sv' | 'ro';

/** Languages with shipped dictionaries, in build order. */
export const BUNDLE_LANGS: readonly BundleLang[] = ['sv', 'ro'];

export interface DictionaryBundle {
  readonly format: typeof BUNDLE_FORMAT;
  readonly lang: BundleLang;
  readonly dict: DictionaryType;
  /** Content hash of the entries: changes iff the data changes. */
  readonly version: string;
  readonly meta: BundleMeta;
  /** Normalised (game-core `normalize`) entries, deduplicated and sorted by code point. */
  readonly entries: readonly string[];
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

function mergeMeta(sources: readonly SourceList[], where: string): SourceMeta {
  // CC0 material may be shipped under any licence, so it joins an attribution licence (BJ-414).
  const all = [...new Set(sources.map((s) => s.meta.licence))];
  const licences = all.length > 1 ? all.filter((l) => l !== 'CC0-1.0') : all;
  if (licences.length !== 1) {
    throw new LicenceError(`${where}: inputs must share one licence, got ${licences.join(', ')}`);
  }
  // The URL credits the licensed source (a CC0 part needs no link).
  const urls = [
    ...new Set(sources.filter((s) => s.meta.licence === licences[0]).map((s) => s.meta.url)),
  ];
  return {
    source: [...new Set(sources.map((s) => s.meta.source))].join('; '),
    licence: licences[0] as BundleMeta['licence'],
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
  dict: DictionaryType,
  sources: readonly SourceList[],
): BuildResult {
  const where = `${lang}/${dict}`;
  if (sources.length === 0) throw new Error(`${where}: no input lists`);
  const meta = mergeMeta(sources, where);
  const kept = new Set<string>();
  const removed = new Set<string>();
  for (const raw of sources.flatMap((s) => s.entries)) {
    const entry = normalize(raw, lang);
    if (entry === '') continue;
    if (containsProfanity(entry, lang)) removed.add(entry);
    else kept.add(entry);
  }
  const entries = [...kept].sort(byCodePoint);
  if (entries.length === 0) throw new Error(`${where}: bundle is empty`);
  const version = createHash('sha256')
    .update(JSON.stringify([BUNDLE_FORMAT, lang, dict, entries]))
    .digest('hex')
    .slice(0, 12);
  const bundle: DictionaryBundle = {
    format: BUNDLE_FORMAT,
    lang,
    dict,
    version,
    meta: validateBundleMeta({ ...meta, count: entries.length }, where),
    entries,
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

/** `supabase/seed/dictionary_entries.sql`: replaces a language's rows with the bundles' entries. */
export function renderSql(bundles: readonly DictionaryBundle[]): string {
  const langs = [...new Set(bundles.map((b) => b.lang))].sort(byCodePoint);
  const out = [
    '-- Generated by `npm run build -w @bokstavsjakt/pipeline` from packages/content/dictionaries.',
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
