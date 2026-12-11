import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseSeedList } from '../src/bundle';
import { DICT_INPUTS } from '../src/config';
import {
  type WdList,
  WD_LISTS,
  cleanLabel,
  recordedQuery,
  renderWdList,
  wdListMeta,
  withBareName,
} from '../src/wdlists';

describe('recorded Wikidata lists (BJ-422)', () => {
  it('cleans labels the way a player writes them', () => {
    expect(cleanLabel('Viby, Sollentuna')).toBe('Viby');
    expect(cleanLabel('Tappström (bostadsområde)')).toBe('Tappström');
    expect(cleanLabel('  Ume   älv ')).toBe('Ume älv');
    expect(cleanLabel('Q12345')).toBeNull();
    expect(cleanLabel('Route 66')).toBeNull();
    expect(cleanLabel('(okänd)')).toBeNull();
    expect(cleanLabel('a b c d e')).toBeNull();
  });

  it('adds the bare name of a Romanian water with a generic word', () => {
    expect(withBareName('Lacul Sevan')).toEqual(['Lacul Sevan', 'Sevan']);
    expect(withBareName('Râul Los Angeles')).toEqual(['Râul Los Angeles', 'Los Angeles']);
    expect(withBareName('Marea Neagră')).toEqual(['Marea Neagră']);
    expect(withBareName('Lacul mic')).toEqual(['Lacul mic']);
    expect(withBareName('Lacul Ia')).toEqual(['Lacul Ia']);
  });

  it('renders a sorted, unique list under a header that records the query', () => {
    const [list] = WD_LISTS as [WdList, ...WdList[]];
    const text = renderWdList(list, ['Malmö', 'Lund', 'Lund', 'Viby, Sollentuna'], '2026-12-11');
    expect(text.startsWith(`# ${list.about}: Wikidata labels (CC0), retrieved 2026-12-11`)).toBe(
      true,
    );
    expect(parseSeedList(text)).toEqual(['Lund', 'Malmö', 'Viby']);
    expect(recordedQuery(text)).toBe(list.query);
    expect(wdListMeta(list, '2026-12-11')).toMatchObject({ licence: 'CC0-1.0' });
  });

  it('builds instance, subclass, country and sitelink filters into the queries', () => {
    const byName = new Map(WD_LISTS.map((l) => [`${l.lang}/${l.list}`, l.query]));
    expect(byName.get('sv/wd-tatort')).toContain('wdt:P31 ?c; rdfs:label ?label.');
    expect(byName.get('sv/wd-sport')).toContain('wdt:P31|wdt:P279 ?c');
    expect(byName.get('ro/wd-localitati')).toContain('wdt:P17 wd:Q218');
    expect(byName.get('sv/wd-stad-varld')).toContain('?s >= 40');
  });

  describe('shipped lists', () => {
    it.each(WD_LISTS.map((l) => [`${l.lang}/${l.list}`, l] as const))(
      '%s is generated from its recorded query and used by a dictionary',
      (_, list) => {
        const dir = join(__dirname, '../seed', list.lang);
        const text = readFileSync(join(dir, `${list.list}.txt`), 'utf8');
        expect(recordedQuery(text)).toBe(list.query);
        expect(parseSeedList(text).length).toBeGreaterThan(10);
        expect(existsSync(join(dir, `${list.list}.meta.json`))).toBe(true);
        const used = Object.values(DICT_INPUTS[list.lang]).some((inputs) =>
          inputs?.includes(list.list),
        );
        expect(used).toBe(true);
      },
    );
  });
});
