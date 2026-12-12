import {
  BUNDLE_LANGS,
  perCountry,
  pipelineCountry,
  type BundleLang,
  type SourceMeta,
} from './bundle';
import type { DictInputs } from './country';

/**
 * Optional Wikidata step (OQ-4). Runs only from the manual "Dictionaries" GitHub Actions workflow,
 * never in tests or `verify`. Wikidata data is CC0. Results are written to
 * `pipeline/.cache/wikidata/<lang>/<dict>.txt` and merged by `build --with-wikidata`.
 */
export const WIKIDATA_ENDPOINT = 'https://query.wikidata.org/sparql';

/** The first country of the registry, when a caller names none. */
const DEFAULT_LANG = BUNDLE_LANGS[0] as BundleLang;

/**
 * Per country: instance-of classes whose labels in its language feed a dictionary (the
 * `wikidataClasses` of each country module).
 */
export const WIKIDATA_CLASSES: Readonly<Record<BundleLang, DictInputs>> = perCountry(
  (c) => c.wikidataClasses,
);

/** SPARQL for labels in `lang` of items that are instances of any of `qids`, popular ones only. */
export function wikidataQuery(
  qids: readonly string[],
  lang: string = DEFAULT_LANG,
  minSitelinks = 5,
): string {
  return [
    'SELECT DISTINCT ?label WHERE {',
    `  VALUES ?class { ${qids.map((q) => `wd:${q}`).join(' ')} }`,
    '  ?item wdt:P31 ?class; rdfs:label ?label; wikibase:sitelinks ?links.',
    `  FILTER(LANG(?label) = "${lang}" && ?links >= ${minSitelinks})`,
    '}',
  ].join('\n');
}

/** Extracts labels from a SPARQL JSON response; throws on an unexpected shape. */
export function parseSparqlLabels(json: unknown): string[] {
  const bindings = (json as { results?: { bindings?: unknown } } | null)?.results?.bindings;
  if (!Array.isArray(bindings)) throw new Error('unexpected SPARQL response');
  return bindings.flatMap((b: unknown) => {
    const value = (b as { label?: { value?: unknown } } | null)?.label?.value;
    return typeof value === 'string' ? [value] : [];
  });
}

export type FetchLike = (
  url: string,
  init: { headers: Record<string, string> },
) => Promise<{
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
  headers?: { get(name: string): string | null };
}>;

const SPARQL_HEADERS = {
  Accept: 'application/sparql-results+json',
  'User-Agent': 'Bokstavsjakt-content-pipeline/0.1 (dictionary build)',
};

/** How a query is retried when the endpoint is busy (HTTP 429, 5xx) or unreachable. */
export interface RetryOptions {
  /** Requests in all, the first included (default 5). */
  readonly attempts?: number;
  /** Wait before the second request; doubles for each one after (default 2 s). */
  readonly baseDelayMs?: number;
  /** Longest wait, also for a `Retry-After` the endpoint sends (default 2 min). */
  readonly maxDelayMs?: number;
  /** Waits; tests pass one that returns at once. */
  readonly sleep?: (ms: number) => Promise<void>;
}

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** A `Retry-After` header (seconds, or an HTTP date) as milliseconds from `now`; null if absent. */
export function retryAfterMs(value: string | null | undefined, now = Date.now()): number | null {
  if (value === null || value === undefined || value.trim() === '') return null;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
  const date = Date.parse(value);
  return Number.isNaN(date) ? null : Math.max(0, date - now);
}

/**
 * GETs `url` and returns its JSON. A busy server (429), a server error (5xx) or a network error is
 * retried with back-off, waiting as long as `Retry-After` asks; any other HTTP error (a bad
 * request) fails at once. The error names `name` (the endpoint).
 */
export async function fetchJson(
  url: string,
  name: string,
  headers: Record<string, string>,
  fetchImpl: FetchLike,
  options: RetryOptions,
): Promise<unknown> {
  const { attempts = 5, baseDelayMs = 2000, maxDelayMs = 120_000, sleep = wait } = options;
  let failure = '';
  for (let attempt = 1; attempt <= attempts; attempt++) {
    let asked: number | null = null;
    try {
      const res = await fetchImpl(url, { headers });
      if (res.ok) return await res.json();
      failure = `HTTP ${res.status}`;
      if (res.status !== 429 && res.status < 500) break;
      asked = retryAfterMs(res.headers?.get('Retry-After'));
    } catch (err) {
      failure = err instanceof Error ? err.message : String(err);
    }
    if (attempt < attempts) {
      await sleep(Math.min(maxDelayMs, asked ?? baseDelayMs * 2 ** (attempt - 1)));
    }
  }
  throw new Error(`${name}: ${failure}`);
}

/**
 * Runs a SPARQL query that selects `?label` and returns the labels, retried as `fetchJson` does.
 */
export async function sparqlLabels(
  endpoint: string,
  query: string,
  fetchImpl: FetchLike,
  options: RetryOptions = {},
): Promise<string[]> {
  const url = `${endpoint}?format=json&query=${encodeURIComponent(query)}`;
  return parseSparqlLabels(await fetchJson(url, endpoint, SPARQL_HEADERS, fetchImpl, options));
}

export async function fetchWikidataLabels(
  dict: string,
  fetchImpl: FetchLike,
  lang: BundleLang = DEFAULT_LANG,
): Promise<string[]> {
  const qids = WIKIDATA_CLASSES[lang][dict];
  if (!qids) throw new Error(`no Wikidata class configured for ${lang}/${dict}`);
  const url = `${WIKIDATA_ENDPOINT}?format=json&query=${encodeURIComponent(wikidataQuery(qids, lang))}`;
  const res = await fetchImpl(url, { headers: SPARQL_HEADERS });
  if (!res.ok) throw new Error(`Wikidata query for ${dict} failed with HTTP ${res.status}`);
  return parseSparqlLabels(await res.json()).sort();
}

export function wikidataMeta(retrieved: string, lang: BundleLang = DEFAULT_LANG): SourceMeta {
  return {
    source: `Wikidata (${pipelineCountry(lang).languageName} labels via SPARQL)`,
    licence: 'CC0-1.0',
    url: 'https://www.wikidata.org',
    retrieved,
  };
}
