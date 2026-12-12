import type { ImportContext } from '../src/country';
import { WIKTIONARY_API, categoryEntries } from '../src/wiktionary-en';

interface Member {
  ns: number;
  title: string;
  type: string;
}

/** A fake MediaWiki API: category → pages of members (a second page through `cmcontinue`). */
function fakeApi(tree: Readonly<Record<string, readonly (readonly Member[])[]>>) {
  const asked: string[] = [];
  const get: ImportContext['get'] = async (url, valid = () => true) => {
    const q = new URL(url).searchParams;
    const cat = q.get('cmtitle') as string;
    asked.push(cat);
    const pages = tree[cat] ?? [[]];
    const at = Number(q.get('cmcontinue') ?? 0);
    const body = {
      batchcomplete: '',
      query: { categorymembers: pages[at] },
      ...(at + 1 < pages.length ? { continue: { cmcontinue: String(at + 1) } } : {}),
    };
    const bytes = Buffer.from(JSON.stringify(body));
    expect(valid(bytes)).toBe(true);
    return bytes;
  };
  return { get, asked };
}

const page = (title: string): Member => ({ ns: 0, title, type: 'page' });
const sub = (title: string): Member => ({ ns: 14, title, type: 'subcat' });

describe('Wiktionary topic categories (BJ-439)', () => {
  it('lists the entries of a category and its subcategories down to a depth', async () => {
    const { get, asked } = fakeApi({
      'Category:hu:Fruits': [
        [page('alma'), page('körte'), sub('Category:hu:Citrus fruits')],
        [page('szilva'), { ns: 10, title: 'Template:x', type: 'page' }, page('alma')],
      ],
      'Category:hu:Citrus fruits': [
        [page('citrom'), sub('Category:hu:Fruits'), sub('Category:hu:Deep')],
      ],
      'Category:hu:Deep': [[page('mély')]],
    });
    expect(await categoryEntries(get, 'Category:hu:Fruits', 1)).toEqual([
      'alma',
      'körte',
      'szilva',
      'citrom',
    ]);
    // Each category is asked once per page; the loop back to Fruits is not followed.
    expect(asked).toEqual([
      'Category:hu:Fruits',
      'Category:hu:Fruits',
      'Category:hu:Citrus fruits',
    ]);
    expect(await categoryEntries(get, 'Category:hu:Fruits', 5)).toContain('mély');
    expect(await categoryEntries(get, 'Category:hu:Fruits', 0)).toEqual([
      'alma',
      'körte',
      'szilva',
    ]);
  });

  it('asks the English Wiktionary API by default, and refuses error answers', async () => {
    let seen = '';
    const get: ImportContext['get'] = async (url, valid = () => true) => {
      seen = url;
      expect(valid(Buffer.from('{"error":{"code":"ratelimited"}}'))).toBe(false);
      expect(valid(Buffer.from('<html>Too many requests</html>'))).toBe(false);
      expect(valid(Buffer.from('{"batchcomplete":""}'))).toBe(false);
      return Buffer.from('{"query":{"categorymembers":[]}}');
    };
    expect(await categoryEntries(get, 'Category:hu:Colors', 0)).toEqual([]);
    expect(
      seen.startsWith(
        `${WIKTIONARY_API}?action=query&list=categorymembers&cmtitle=Category%3Ahu%3AColors&`,
      ),
    ).toBe(true);
  });
});
