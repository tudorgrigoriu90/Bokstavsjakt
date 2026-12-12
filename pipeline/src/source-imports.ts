// Seed lists imported from official files and APIs (BJ-439): `npm run source-import -w
// @bokstavsjakt/pipeline -- <code>` runs the `sourceImports` of the country modules. Every file a
// loader reads goes through a cache (`pipeline/.cache/sources/<code>/`, not committed) that
// records its URL and retrieval date, so a list can be rebuilt from the same files, and the
// written `<list>.meta.json` carries the date of the files it was made from.

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { BUNDLE_LANGS, parseSeedList, pipelineCountry, type BundleLang } from './bundle';
import type { CountrySourceImport, ImportContext } from './country';
import { retryAfterMs } from './wikidata';

export interface SourceImportList extends CountrySourceImport {
  readonly lang: BundleLang;
}

/** The imported lists of every country, from the country modules (`countries/<code>.ts`). */
export const SOURCE_IMPORTS: readonly SourceImportList[] = BUNDLE_LANGS.flatMap((lang) =>
  (pipelineCountry(lang).sourceImports ?? []).map((imp) => ({ lang, ...imp })),
);

/** A `fetch` that returns bytes. */
export type BytesFetch = (
  url: string,
  init: { headers: Record<string, string> },
) => Promise<{
  ok: boolean;
  status: number;
  arrayBuffer(): Promise<ArrayBuffer>;
  headers?: { get(name: string): string | null };
}>;

/** Busy or overloaded; any other HTTP error (a 500 for a record the server cannot serve) fails at once. */
const RETRY_STATUS: readonly number[] = [429, 502, 503, 504];

/** A generic client name: no personal details are sent anywhere. */
const HEADERS = { 'User-Agent': 'Bokstavsjakt-content-pipeline/0.1 (dictionary build)' };

export interface DownloaderOptions {
  /** Cache directory of one country (`pipeline/.cache/sources/<code>`). */
  readonly dir: string;
  readonly fetchImpl: BytesFetch;
  /** Today's date (YYYY-MM-DD), recorded for what is downloaded now. */
  readonly today: string;
  /** Pause before every download, to be polite to the publisher (default 1 s). */
  readonly delayMs?: number;
  /** Requests per URL in all (default 5); HTTP 429, 502–504 and network errors are retried. */
  readonly attempts?: number;
  /** Wait before the second request; doubles for each one after (default 5 s, at most 2 min). */
  readonly baseDelayMs?: number;
  /** Waits; tests pass one that returns at once. */
  readonly sleep?: (ms: number) => Promise<void>;
}

export interface Downloader {
  readonly get: ImportContext['get'];
  /** The latest retrieval date of the files returned so far, or null before the first. */
  latest(): string | null;
}

type CacheIndex = Record<string, { file: string; retrieved: string }>;

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** Files by URL from the cache, downloading what is missing (see `DownloaderOptions`). */
export function cachedDownloader(options: DownloaderOptions): Downloader {
  const { dir, fetchImpl, today, delayMs = 1000, attempts = 5, baseDelayMs = 5000 } = options;
  const sleep = options.sleep ?? wait;
  const indexFile = join(dir, 'index.json');
  const index: CacheIndex = existsSync(indexFile)
    ? (JSON.parse(readFileSync(indexFile, 'utf8')) as CacheIndex)
    : {};
  let latest: string | null = null;
  const used = (retrieved: string): void => {
    if (latest === null || retrieved > latest) latest = retrieved;
  };

  async function download(url: string, valid: (bytes: Buffer) => boolean): Promise<Buffer> {
    let failure = '';
    for (let attempt = 1; attempt <= attempts; attempt++) {
      let asked: number | null = null;
      await sleep(delayMs);
      try {
        const res = await fetchImpl(url, { headers: HEADERS });
        if (res.ok) {
          const bytes = Buffer.from(await res.arrayBuffer());
          if (valid(bytes)) return bytes;
          failure = 'the answer is not what was asked for';
        } else {
          failure = `HTTP ${res.status}`;
          if (!RETRY_STATUS.includes(res.status)) break;
          asked = retryAfterMs(res.headers?.get('Retry-After'));
        }
      } catch (err) {
        failure = err instanceof Error ? err.message : String(err);
      }
      if (attempt < attempts)
        await sleep(Math.min(120_000, asked ?? baseDelayMs * 2 ** (attempt - 1)));
    }
    throw new Error(`${url}: ${failure}`);
  }

  return {
    async get(url, valid = () => true) {
      const cached = index[url];
      if (cached !== undefined && existsSync(join(dir, cached.file))) {
        used(cached.retrieved);
        return readFileSync(join(dir, cached.file));
      }
      const bytes = await download(url, valid);
      const file = `${createHash('sha256').update(url).digest('hex').slice(0, 16)}.bin`;
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, file), bytes);
      index[url] = { file, retrieved: today };
      writeFileSync(indexFile, JSON.stringify(index, null, 2) + '\n');
      used(today);
      return bytes;
    },
    latest: () => latest,
  };
}

/** The generated seed list: a header with the provenance and the command, then the entries. */
export function renderImportList(
  imp: SourceImportList,
  entries: readonly string[],
  retrieved: string,
): string {
  return (
    [
      `# ${imp.about}. Source: ${imp.source}; licence ${imp.licence}; retrieved ${retrieved} (${imp.story}).`,
      `# Generated by \`npm run source-import -w @bokstavsjakt/pipeline -- ${imp.lang}/${imp.list}\`` +
        (imp.url === null ? '.' : ` from ${imp.url}.`),
      ...entries,
    ].join('\n') + '\n'
  );
}

/** Provenance of an imported list (`<list>.meta.json`). */
export function importMeta(
  imp: SourceImportList,
  retrieved: string,
): Record<string, string | null> {
  return { source: imp.source, licence: imp.licence, url: imp.url, retrieved };
}

/** The two files of an imported list. */
export interface ImportedList {
  /** `seed/<lang>/<list>.txt` */
  readonly text: string;
  /** `seed/<lang>/<list>.meta.json` */
  readonly meta: Record<string, string | null>;
  readonly entries: number;
}

/**
 * Runs one import: its loader reads through `downloader` and the country's seed lists in
 * `seedDir`. The retrieval date is the latest of the files read (downloaded or seed lists);
 * throws when the loader finds nothing.
 */
export async function runImport(
  imp: SourceImportList,
  downloader: Downloader,
  seedDir: string,
): Promise<ImportedList> {
  const dates: string[] = [];
  const seed = (list: string): string[] => {
    const meta = join(seedDir, imp.lang, `${list}.meta.json`);
    const sources = join(seedDir, imp.lang, 'sources.json');
    const from = existsSync(meta) ? meta : sources;
    dates.push((JSON.parse(readFileSync(from, 'utf8')) as { retrieved: string }).retrieved);
    return parseSeedList(readFileSync(join(seedDir, imp.lang, `${list}.txt`), 'utf8'));
  };
  const entries = await imp.load({ get: downloader.get, seed });
  if (entries.length === 0) throw new Error(`${imp.lang}/${imp.list}: the sources gave no entries`);
  const latest = downloader.latest();
  const retrieved = [...dates, ...(latest === null ? [] : [latest])].sort().pop();
  if (retrieved === undefined) throw new Error(`${imp.lang}/${imp.list}: read no source`);
  return {
    text: renderImportList(imp, entries, retrieved),
    meta: importMeta(imp, retrieved),
    entries: entries.length,
  };
}
