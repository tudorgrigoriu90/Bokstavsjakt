// BJ-431 · Czechia's pipeline module: the recorded queries, the lists made from downloaded files
// and the hand-made gap-fill lists.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseSeedList } from '../src/bundle';
import { country } from '../src/countries/cs';
import { describeRule } from '../src/files';

const seed = (list: string): string[] =>
  parseSeedList(readFileSync(join(__dirname, '..', 'seed', 'cs', `${list}.txt`), 'utf8'));
const fileList = (name: string) => {
  const found = (country.fileLists ?? []).find((l) => l.list === name);
  if (found === undefined) throw new Error(`no file list ${name}`);
  return found;
};

describe('Czechia in the pipeline (BJ-431)', () => {
  it('feeds the eight default categories from official lists first', () => {
    expect(country.inputs.stad?.[0]).toBe('obce');
    expect(country.inputs.land?.slice(0, 2)).toEqual(['zeme-czso', 'eu-zeme']);
    expect(country.inputs.vatten?.slice(0, 2)).toEqual(['gn-reky', 'gn-nadrze-jezera']);
    expect(country.inputs.yrke).toEqual(['esco-povolani', 'esco-povolani-hlavni-slovo']);
    expect(country.inputs.fornamn).toEqual(['jmena-wikidata']);
    expect(country.nameLists).toEqual([
      { list: 'jmena-wikidata', min: 2, source: 'Wikidata, CC0' },
    ]);
  });

  it('records Czech labels only, mountains in Czechia only', () => {
    for (const list of country.wdLists) {
      expect([list.list, /"cs"|cs\.wikipedia/u.test(list.query)]).toEqual([list.list, true]);
    }
    const hory = country.wdLists.find((l) => l.list === 'wd-hory-cz');
    expect(hory?.query).toContain('wdt:P17 wd:Q213');
  });

  it('keeps current municipalities only and at most six words', () => {
    expect(describeRule(fileList('obce'))).toBe(
      'csv; rows where admnepo is 9999-09-09; names from text; at most 6 words',
    );
    expect(seed('obce')).toHaveLength(5345);
  });

  it('credits every official source under CC BY 4.0, derived lists like their sources', () => {
    const licence = new Map((country.fileLists ?? []).map((l) => [l.list, l.meta.licence]));
    for (const list of country.fileLists ?? []) {
      const expected =
        list.source.kind === 'file'
          ? 'CC-BY-4.0'
          : (licence.get(list.source.from[0] ?? '') ?? 'CC0-1.0'); // Wikidata lists: CC0
      expect([list.list, list.meta.licence]).toEqual([list.list, expected]);
    }
  });

  it('derives head words that are nouns, not adjectives or plurals', () => {
    const heads = seed('esco-povolani-hlavni-slovo');
    expect(heads).toEqual(expect.arrayContaining(['Učitel', 'Řidič', 'Dělník']));
    expect(heads.filter((h) => /(ý|á|é|í|ová|i)$/u.test(h))).toEqual([]);
  });

  it.each(['hand-barvy', 'hand-ovoce'])(
    '%s is short, has no duplicates and justifies every entry',
    (list) => {
      const entries = seed(list);
      expect(entries.length).toBeGreaterThan(0);
      expect(entries.length).toBeLessThanOrEqual(10);
      expect(new Set(entries).size).toBe(entries.length);
      const lines = readFileSync(join(__dirname, '..', 'seed', 'cs', `${list}.txt`), 'utf8')
        .split('\n')
        .map((l) => l.trim());
      for (const entry of entries) {
        expect([entry, lines[lines.indexOf(entry) - 1]?.startsWith('# ')]).toEqual([entry, true]);
      }
    },
  );
});
