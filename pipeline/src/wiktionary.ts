// Recorded Wiktionary seed lists (BJ-435). A list is the page titles of one topic category of a
// Wiktionary edition and of its sub-categories (MediaWiki API `list=categorymembers`). The
// category is written into the header of the generated `seed/<lang>/<list>.txt`, so the list can
// be re-run and reviewed; `npm run wikt-lists -w @bokstavsjakt/pipeline` refreshes them (network).
// Wiktionary text is CC BY-SA 4.0. Used where an official list does not exist and Wikidata's
// everyday classes are noise (food, clothes, instruments …; research dossier of BJ-435).

import { BUNDLE_LANGS, pipelineCountry, type BundleLang } from './bundle';
import type { CountryWiktList } from './country';
import { inScript } from './names';
import { retryAfterMs, type FetchLike, type RetryOptions } from './wikidata';

export interface WiktList extends CountryWiktList {
  readonly lang: BundleLang;
  /** The country's script: titles in another script are dropped (default Latin). */
  readonly script: string;
}

/** The recorded Wiktionary lists of every country, from the country modules. */
export const WIKT_LISTS: readonly WiktList[] = BUNDLE_LANGS.flatMap((lang) => {
  const country = pipelineCountry(lang);
  const script = country.labelScript ?? country.nameScript ?? 'Latin';
  return (country.wiktLists ?? []).map((list) => ({ lang, script, ...list }));
});

/** The API of the Wiktionary in the list's language. */
export const wiktionaryApi = (lang: string): string => `https://${lang}.wiktionary.org/w/api.php`;

const HEADERS = { 'User-Agent': 'Bokstavsjakt-content-pipeline/0.1 (dictionary build)' };

interface Member {
  readonly title: string;
  readonly type: string;
}

function parseMembers(json: unknown): { members: Member[]; next: Record<string, string> | null } {
  const body = json as {
    query?: { categorymembers?: unknown };
    continue?: Record<string, string>;
  } | null;
  const members = body?.query?.categorymembers;
  if (!Array.isArray(members)) throw new Error('unexpected MediaWiki response');
  return {
    members: members.flatMap((m: unknown) => {
      const { title, type } = (m ?? {}) as { title?: unknown; type?: unknown };
      return typeof title === 'string' && typeof type === 'string' ? [{ title, type }] : [];
    }),
    next: body?.continue ?? null,
  };
}

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** What a category walk found: page titles and the categories read, in the order read. */
export interface CategoryWalk {
  readonly titles: readonly string[];
  readonly categories: readonly string[];
}

/**
 * Page titles of `category` and of its sub-categories down to `depth` levels, in the order the
 * API returns them. Each request waits `delayMs` after it (the API asks clients to be polite); a
 * failed request is retried `attempts` times with a doubling wait, or as long as a busy API asks
 * (`Retry-After`), never longer than `maxDelayMs`.
 */
export async function walkCategory(
  api: string,
  category: string,
  depth: number,
  fetchImpl: FetchLike,
  options: RetryOptions & { readonly delayMs?: number } = {},
): Promise<CategoryWalk> {
  const {
    attempts = 5,
    baseDelayMs = 5000,
    maxDelayMs = 120_000,
    sleep = wait,
    delayMs = 1000,
  } = options;
  const request = async (params: Record<string, string>): Promise<unknown> => {
    const url = `${api}?${new URLSearchParams({ format: 'json', ...params }).toString()}`;
    let failure = '';
    for (let attempt = 1; attempt <= attempts; attempt++) {
      let asked: number | null = null;
      try {
        const res = await fetchImpl(url, { headers: HEADERS });
        await sleep(delayMs);
        if (res.ok) return await res.json();
        failure = `HTTP ${res.status}`;
        asked = retryAfterMs(res.headers?.get('retry-after'));
      } catch (err) {
        failure = err instanceof Error ? err.message : String(err);
      }
      const backOff = asked ?? baseDelayMs * 2 ** (attempt - 1);
      if (attempt < attempts) await sleep(Math.min(backOff, maxDelayMs));
    }
    throw new Error(`${api}: ${failure}`);
  };
  const titles: string[] = [];
  const categories: string[] = [];
  const queue = [{ category, level: 0 }];
  for (let item = queue.shift(); item !== undefined; item = queue.shift()) {
    if (categories.includes(item.category)) continue;
    categories.push(item.category);
    let next: Record<string, string> | null = {};
    while (next !== null) {
      const page = parseMembers(
        await request({
          action: 'query',
          list: 'categorymembers',
          cmtitle: item.category,
          cmlimit: '500',
          cmprop: 'title|type',
          ...next,
        }),
      );
      for (const m of page.members) {
        if (m.type === 'page') titles.push(m.title);
        else if (m.type === 'subcat' && item.level < depth) {
          queue.push({ category: m.title, level: item.level + 1 });
        }
      }
      next = page.next;
    }
  }
  return { titles, categories };
}

/**
 * The titles a player could write: in the country's script (letters, marks, spaces, hyphens,
 * apostrophes), without digits, at most four words, without duplicates, in code-point order.
 */
export function cleanTitles(titles: readonly string[], script: string): string[] {
  const typeable = inScript(script);
  const kept = titles
    .map((t) => t.normalize('NFC').replace(/\s+/g, ' ').trim())
    .filter((t) => typeable.test(t) && t.split(' ').length <= 4);
  return [...new Set(kept)].sort();
}

/** The generated file: a header with the recorded category and the date, then the titles. */
export function renderWiktList(list: WiktList, walk: CategoryWalk, retrieved: string): string {
  const titles = cleanTitles(walk.titles, list.script);
  return (
    [
      `# ${list.about}: ${list.lang}.wiktionary.org (CC BY-SA 4.0), retrieved ${retrieved} (${list.story ?? 'BJ-435'}).`,
      '# Generated by `npm run wikt-lists -w @bokstavsjakt/pipeline`: page titles of the category',
      `#   ${list.category}`,
      `# and its sub-categories down to ${list.depth ?? 2} levels (${walk.categories.length} categories, ${walk.titles.length} pages; kept: ${list.script} script, no digits, at most 4 words).`,
      ...titles,
    ].join('\n') + '\n'
  );
}

/** Provenance of a generated list (`<list>.meta.json`). */
export function wiktListMeta(list: WiktList, retrieved: string): Record<string, string> {
  return {
    source: `Wiktionary (${list.lang}.wiktionary.org) contributors: ${list.about} (category recorded in pipeline/seed/${list.lang}/${list.list}.txt, ${list.story ?? 'BJ-435'})`,
    licence: 'CC-BY-SA-4.0',
    url: `https://${list.lang}.wiktionary.org`,
    retrieved,
  };
}

/** Walks a list's category and returns the two files to write. */
export async function recordWiktList(
  list: WiktList,
  retrieved: string,
  fetchImpl: FetchLike,
  options: RetryOptions & { readonly delayMs?: number } = {},
): Promise<{ text: string; meta: Record<string, string>; pages: number }> {
  const walk = await walkCategory(
    wiktionaryApi(list.lang),
    list.category,
    list.depth ?? 2,
    fetchImpl,
    options,
  );
  return {
    text: renderWiktList(list, walk, retrieved),
    meta: wiktListMeta(list, retrieved),
    pages: walk.titles.length,
  };
}

/**
 * A `fetch` that answers category-member requests from recorded API responses
 * (`[{ category, response }]`, in the order they were fetched), so a walk can be repeated from a
 * saved download when the API refuses (HTTP 429). A request that was not recorded gets HTTP 404.
 */
export function replayFetch(records: readonly unknown[]): FetchLike {
  const answers = new Map<string, unknown>();
  const after = new Map<string, string>();
  for (const record of records) {
    const { category, response } = (record ?? {}) as { category?: unknown; response?: unknown };
    if (typeof category !== 'string' || typeof response !== 'object' || response === null) {
      throw new Error('recorded response without query');
    }
    answers.set(`${category}|${after.get(category) ?? ''}`, response);
    const next = (response as { continue?: { cmcontinue?: string } }).continue?.cmcontinue;
    after.set(category, next ?? '');
  }
  return async (url) => {
    const params = new URL(url, 'https://replay.invalid/').searchParams;
    const found = answers.get(`${params.get('cmtitle') ?? ''}|${params.get('cmcontinue') ?? ''}`);
    return {
      ok: found !== undefined,
      status: found === undefined ? 404 : 200,
      json: async () => found,
    };
  };
}
