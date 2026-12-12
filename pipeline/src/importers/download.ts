// API downloads that `import --fetch` makes itself (BJ-427): data that is offered through an API
// rather than as one file. Each writes a file the formats in `formats.ts` read.

import { fetchJson, type FetchLike, type RetryOptions } from '../wikidata';
import type { EscoRecord } from './formats';

const HEADERS = {
  Accept: 'application/json',
  'User-Agent': 'Bokstavsjakt-content-pipeline/0.1 (dictionary build)',
};

/** Pause between two requests to the same API, to be polite (default 0.5 s). */
export interface DownloadOptions extends RetryOptions {
  readonly pauseMs?: number;
}

const pause = async (options: DownloadOptions): Promise<void> => {
  const ms = options.pauseMs ?? 500;
  if (ms > 0) await (options.sleep ?? ((t) => new Promise((r) => setTimeout(r, t))))(ms);
};

/** The ESCO search API, version 1.2.0 (the version BJ-414 and BJ-420 used). */
export const ESCO_API = 'https://ec.europa.eu/esco/api/search';

interface EscoPage {
  readonly total?: number;
  readonly _embedded?: { readonly results?: readonly Record<string, unknown>[] };
}

const labelIn = (value: unknown, language: string): unknown =>
  (value as Record<string, unknown> | undefined)?.[language];

/** One ESCO API result, Polish (or `language`) fields only. */
export function escoRecord(result: Record<string, unknown>, language: string): EscoRecord {
  const preferred = labelIn(result['preferredLabel'], language);
  const alternative = labelIn(result['alternativeLabel'], language);
  const title = result['title'];
  return {
    uri: String(result['uri']),
    preferredLabel:
      typeof preferred === 'string' ? preferred : typeof title === 'string' ? title : null,
    alternativeLabel: Array.isArray(alternative)
      ? alternative.filter((a): a is string => typeof a === 'string')
      : [],
  };
}

/**
 * Every ESCO occupation with its labels in `language`, as JSON lines of `EscoRecord`, sorted by
 * URI. Pages of 25 (the API's `offset` counts pages). A page the API cannot serve in full (it
 * answers 5xx for some) is fetched again without the full records and keeps only the titles.
 */
export async function downloadEsco(
  language: string,
  fetchImpl: FetchLike,
  options: DownloadOptions,
): Promise<string> {
  const base = `${ESCO_API}?language=${language}&type=occupation&selectedVersion=v1.2.0`;
  const get = async (query: string): Promise<EscoPage> =>
    (await fetchJson(`${base}&${query}`, ESCO_API, HEADERS, fetchImpl, options)) as EscoPage;
  const total = (await get('full=false&limit=1&offset=0')).total ?? 0;
  const byUri = new Map<string, EscoRecord>();
  for (let page = 0; page * 25 < total; page++) {
    await pause(options);
    let results: readonly Record<string, unknown>[];
    try {
      results = (await get(`full=true&limit=25&offset=${page}`))._embedded?.results ?? [];
    } catch {
      results = (await get(`full=false&limit=25&offset=${page}`))._embedded?.results ?? [];
    }
    for (const r of results) {
      const record = escoRecord(r, language);
      byUri.set(record.uri, record);
    }
  }
  if (byUri.size < total) throw new Error(`ESCO: ${byUri.size} of ${total} occupations received`);
  return (
    [...byUri.values()]
      .sort((a, b) => (a.uri < b.uri ? -1 : 1))
      .map((r) => JSON.stringify(r))
      .join('\n') + '\n'
  );
}

interface LinksAnswer {
  readonly continue?: Record<string, string>;
  readonly query?: {
    readonly pages?: readonly { readonly title: string; readonly links?: { title: string }[] }[];
  };
}

/**
 * The links (main namespace) of Wiktionary pages on `site` (e.g. `pl.wiktionary.org`), through
 * the MediaWiki API with continuation: JSON of page title → link titles, sorted.
 */
export async function downloadWiktionaryLinks(
  site: string,
  pages: readonly string[],
  fetchImpl: FetchLike,
  options: DownloadOptions,
): Promise<string> {
  const api = `https://${site}/w/api.php`;
  const links = new Map<string, Set<string>>(pages.map((p) => [p, new Set()]));
  let next: Record<string, string> | undefined = {};
  while (next !== undefined) {
    const params = new URLSearchParams({
      action: 'query',
      prop: 'links',
      plnamespace: '0',
      pllimit: 'max',
      format: 'json',
      formatversion: '2',
      titles: pages.join('|'),
      ...next,
    });
    const answer = (await fetchJson(
      `${api}?${params}`,
      api,
      HEADERS,
      fetchImpl,
      options,
    )) as LinksAnswer;
    for (const page of answer.query?.pages ?? []) {
      for (const link of page.links ?? []) links.get(page.title)?.add(link.title);
    }
    next = answer.continue;
    if (next !== undefined) await pause(options);
  }
  const missing = [...links].filter(([, set]) => set.size === 0).map(([page]) => page);
  if (missing.length > 0) throw new Error(`Wiktionary: no links on ${missing.join(', ')}`);
  return (
    JSON.stringify(
      Object.fromEntries([...links].sort().map(([page, set]) => [page, [...set].sort()])),
      null,
      1,
    ) + '\n'
  );
}
