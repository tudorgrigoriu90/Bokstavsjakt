// Words of a language by topic from the English Wiktionary (BJ-439): the categories
// "Category:<code>:<Topic>" (e.g. "Category:hu:Fruits") list the lemmas editors filed under a
// topic. Text of Wiktionary is CC BY-SA 4.0. The MediaWiki API is asked one page at a time
// through the import cache (polite pauses, back-off on "too many requests").

import type { ImportContext } from './country';

export const WIKTIONARY_API = 'https://en.wiktionary.org/w/api.php';

interface MemberPage {
  query?: { categorymembers: { ns: number; title: string; type: string }[] };
  continue?: { cmcontinue: string };
  error?: unknown;
}

/** An API answer that lists members (a rate-limit or lag error is not one, and is retried). */
const isMemberPage = (bytes: Buffer): boolean => {
  try {
    const page = JSON.parse(bytes.toString('utf8')) as MemberPage;
    return page.error === undefined && Array.isArray(page.query?.categorymembers);
  } catch {
    return false;
  }
};

/**
 * The titles of the entries (main namespace) in `category` and its subcategories down to
 * `depth` levels, without duplicates, in the order found.
 */
export async function categoryEntries(
  get: ImportContext['get'],
  category: string,
  depth: number,
  api = WIKTIONARY_API,
): Promise<string[]> {
  const titles = new Set<string>();
  const seen = new Set<string>();
  let level = [category];
  for (let d = 0; d <= depth && level.length > 0; d++) {
    const next: string[] = [];
    for (const cat of level.filter((c) => !seen.has(c))) {
      seen.add(cat);
      let cont = '';
      do {
        const url =
          `${api}?action=query&list=categorymembers&cmtitle=${encodeURIComponent(cat)}` +
          `&cmlimit=500&cmprop=title|type&format=json&maxlag=5${cont}`;
        const page = JSON.parse((await get(url, isMemberPage)).toString('utf8')) as MemberPage;
        // `isMemberPage` has checked that the members are there.
        const members = (page.query as NonNullable<MemberPage['query']>).categorymembers;
        for (const m of members) {
          if (m.type === 'page' && m.ns === 0) titles.add(m.title);
          else if (m.type === 'subcat') next.push(m.title);
        }
        cont = page.continue ? `&cmcontinue=${encodeURIComponent(page.continue.cmcontinue)}` : '';
      } while (cont !== '');
    }
    level = next;
  }
  return [...titles];
}
