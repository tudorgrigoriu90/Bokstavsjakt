import type { FetchLike } from '../src/wikidata';
import {
  WIKT_LISTS,
  cleanTitles,
  recordWiktList,
  renderWiktList,
  walkCategory,
  wiktListMeta,
  wiktionaryApi,
  type WiktList,
  replayFetch,
} from '../src/wiktionary';

/** A fake MediaWiki API: category title → pages of members (continued by index). */
function fakeApi(tree: Record<string, { title: string; type: string }[][]>): {
  fetch: FetchLike;
  urls: string[];
} {
  const urls: string[] = [];
  const fetch: FetchLike = async (url) => {
    urls.push(url);
    const params = new URL(url).searchParams;
    const pages = tree[params.get('cmtitle') ?? ''] ?? [[]];
    const at = Number(params.get('cmcontinue') ?? 0);
    const body = {
      query: { categorymembers: pages[at] },
      ...(at + 1 < pages.length ? { continue: { cmcontinue: String(at + 1) } } : {}),
    };
    return { ok: true, status: 200, json: async () => body };
  };
  return { fetch, urls };
}

const quick = { sleep: async () => undefined };

const list: WiktList = {
  lang: 'el',
  script: 'Greek',
  list: 'wikt-frouta',
  about: 'φρούτα',
  category: 'Κατηγορία:Φρούτα (νέα ελληνικά)',
};

describe('walkCategory', () => {
  it('reads pages, follows continuation and sub-categories down to the depth', async () => {
    const { fetch, urls } = fakeApi({
      'Κατηγορία:Α': [
        [
          { title: 'μήλο', type: 'page' },
          { title: 'Κατηγορία:Β', type: 'subcat' },
        ],
        [
          { title: 'αχλάδι', type: 'page' },
          { title: 'Αρχείο:x.png', type: 'file' },
        ],
      ],
      'Κατηγορία:Β': [
        [
          { title: 'κεράσι', type: 'page' },
          { title: 'Κατηγορία:Γ', type: 'subcat' },
          { title: 'Κατηγορία:Α', type: 'subcat' },
        ],
      ],
      'Κατηγορία:Γ': [[{ title: 'βύσσινο', type: 'page' }]],
    });
    const walk = await walkCategory(wiktionaryApi('el'), 'Κατηγορία:Α', 1, fetch, quick);
    expect(walk).toEqual({
      titles: ['μήλο', 'αχλάδι', 'κεράσι'],
      categories: ['Κατηγορία:Α', 'Κατηγορία:Β'],
    });
    expect(urls).toHaveLength(3);
    expect(urls[0]).toContain('https://el.wiktionary.org/w/api.php?format=json&action=query');
    // A category seen before is not read again, even when a sub-category points back to it.
    const deep = await walkCategory(wiktionaryApi('el'), 'Κατηγορία:Α', 2, fetch, quick);
    expect(deep.categories).toEqual(['Κατηγορία:Α', 'Κατηγορία:Β', 'Κατηγορία:Γ']);
    expect(deep.titles).toContain('βύσσινο');
  });

  it('retries a failed request with a doubling wait, then gives up', async () => {
    const waits: number[] = [];
    let calls = 0;
    const flaky: FetchLike = async () => {
      calls++;
      if (calls === 1) throw new Error('reset');
      if (calls === 2) return { ok: false, status: 503, json: async () => null };
      return { ok: true, status: 200, json: async () => ({ query: { categorymembers: [] } }) };
    };
    const sleep = async (ms: number) => {
      waits.push(ms);
    };
    await expect(walkCategory('api', 'K', 0, flaky, { sleep, delayMs: 7 })).resolves.toEqual({
      titles: [],
      categories: ['K'],
    });
    expect(waits).toEqual([5000, 7, 10000, 7]);

    const down: FetchLike = async () => ({ ok: false, status: 500, json: async () => null });
    await expect(walkCategory('api', 'K', 0, down, { ...quick, attempts: 2 })).rejects.toThrow(
      'api: HTTP 500',
    );
    const broken: FetchLike = async () => {
      throw 'offline';
    };
    await expect(walkCategory('api', 'K', 0, broken, { ...quick, attempts: 1 })).rejects.toThrow(
      'api: offline',
    );
  });

  it('is polite by default: one second after each request', async () => {
    const one: FetchLike = async () => ({
      ok: true,
      status: 200,
      json: async () => ({ query: { categorymembers: [{ title: 'μήλο', type: 'page' }] } }),
    });
    const started = Date.now();
    await expect(walkCategory('api', 'K', 0, one)).resolves.toEqual({
      titles: ['μήλο'],
      categories: ['K'],
    });
    const list = WIKT_LISTS[0] as WiktList;
    await expect(recordWiktList({ ...list, depth: 0 }, '2026-12-12', one)).resolves.toMatchObject({
      pages: 1,
    });
    expect(Date.now() - started).toBeGreaterThanOrEqual(1900);
  });

  it('waits as long as a busy API asks (Retry-After), within the longest wait', async () => {
    const waits: number[] = [];
    let calls = 0;
    const busy: FetchLike = async () => {
      calls++;
      if (calls <= 2) {
        const after = calls === 1 ? '22' : '9999';
        return { ok: false, status: 429, json: async () => null, headers: { get: () => after } };
      }
      return { ok: true, status: 200, json: async () => ({ query: { categorymembers: [] } }) };
    };
    const sleep = async (ms: number) => {
      waits.push(ms);
    };
    await walkCategory('api', 'K', 0, busy, { sleep, delayMs: 7, maxDelayMs: 60_000 });
    expect(waits).toEqual([7, 22_000, 7, 60_000, 7]);
  });

  it('refuses a response that is not a category member list and skips odd members', async () => {
    const odd: FetchLike = async () => ({
      ok: true,
      status: 200,
      json: async () => ({ query: { categorymembers: [null, { title: 7, type: 'page' }] } }),
    });
    await expect(walkCategory('api', 'K', 0, odd, quick)).resolves.toEqual({
      titles: [],
      categories: ['K'],
    });
    const bad: FetchLike = async () => ({ ok: true, status: 200, json: async () => null });
    await expect(walkCategory('api', 'K', 0, bad, quick)).rejects.toThrow(
      'unexpected MediaWiki response',
    );
  });
});

describe('replayFetch', () => {
  it('answers the requests of a walk from recorded API responses, page by page', async () => {
    const records = [
      {
        category: 'Κατηγορία:Α',
        depth: 0,
        response: {
          continue: { cmcontinue: 'page|2', continue: '-||' },
          query: { categorymembers: [{ title: 'αχλάδι', type: 'page' }] },
        },
      },
      {
        category: 'Κατηγορία:Α',
        depth: 0,
        response: {
          query: {
            categorymembers: [
              { title: 'ανανάς', type: 'page' },
              { title: 'Κατηγορία:Β', type: 'subcat' },
            ],
          },
        },
      },
      {
        category: 'Κατηγορία:Β',
        depth: 1,
        response: { query: { categorymembers: [{ title: 'βύσσινο', type: 'page' }] } },
      },
    ];
    const replay = replayFetch(records);
    const walk = await walkCategory(wiktionaryApi('el'), 'Κατηγορία:Α', 2, replay, quick);
    expect(walk).toEqual({
      titles: ['αχλάδι', 'ανανάς', 'βύσσινο'],
      categories: ['Κατηγορία:Α', 'Κατηγορία:Β'],
    });
    // A request that was not recorded is a 404, so the walk fails instead of guessing.
    const shallow = replayFetch(records.slice(0, 1));
    await expect(
      walkCategory('api', 'Κατηγορία:Α', 0, shallow, { ...quick, attempts: 1 }),
    ).rejects.toThrow('api: HTTP 404');
    await expect(replayFetch([])('api', { headers: {} })).resolves.toMatchObject({
      ok: false,
    });
    for (const odd of [null, { category: 'K' }, { category: 'K', response: null }]) {
      expect(() => replayFetch([odd])).toThrow('recorded response without query');
    }
  });
});

describe('cleanTitles', () => {
  it('keeps titles in the script a player types, once each, in code-point order', () => {
    expect(
      cleanTitles(
        [
          'μήλο',
          ' πορτοκάλι ',
          'apple',
          'μήλο',
          'βιταμίνη C',
          'Β12',
          'α β γ δ ε',
          'φρούτο του δάσους',
          'μήλο',
        ],
        'Greek',
      ),
    ).toEqual(['μήλο', 'πορτοκάλι', 'φρούτο του δάσους']);
  });
});

describe('a recorded list', () => {
  it('writes the category, the counts and the rule into the header, and CC BY-SA meta', async () => {
    const { fetch } = fakeApi({ [list.category]: [[{ title: 'μήλο', type: 'page' }]] });
    const recorded = await recordWiktList(list, '2026-12-12', fetch, quick);
    expect(recorded.pages).toBe(1);
    expect(recorded.text).toBe(
      [
        '# φρούτα: el.wiktionary.org (CC BY-SA 4.0), retrieved 2026-12-12 (BJ-435).',
        '# Generated by `npm run wikt-lists -w @bokstavsjakt/pipeline`: page titles of the category',
        '#   Κατηγορία:Φρούτα (νέα ελληνικά)',
        '# and its sub-categories down to 2 levels (1 categories, 1 pages; kept: Greek script, no digits, at most 4 words).',
        'μήλο',
        '',
      ].join('\n'),
    );
    expect(recorded.meta).toEqual(wiktListMeta(list, '2026-12-12'));
    expect(recorded.meta).toMatchObject({
      licence: 'CC-BY-SA-4.0',
      url: 'https://el.wiktionary.org',
    });
    expect(
      renderWiktList(
        { ...list, depth: 0, story: 'BJ-999' },
        { titles: [], categories: ['K'] },
        'd',
      ),
    ).toContain('(BJ-999)');
    expect(wiktListMeta({ ...list, story: 'BJ-999' }, 'd').source).toContain('BJ-999');
  });

  it('comes from the country modules, with the country script', () => {
    for (const l of WIKT_LISTS) {
      expect(l.list).toMatch(/^wikt-/);
      expect(l.category).toMatch(/^Κατηγορία:/);
      expect(l.script).toBe('Greek');
    }
    expect(WIKT_LISTS.length).toBeGreaterThan(10);
  });
});
