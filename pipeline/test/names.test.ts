import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseSeedList } from '../src/bundle';
import { MIN_BEARERS, namesFromCounts, parseBearerCounts, renderNameList } from '../src/names';

const TSV = [
  '# comment',
  'name\tborn_1985\tborn_1975',
  'Andrei\t194\t231',
  'Júnior\t1\t1',
  'Ilinca\t1\t2',
  'Алёна\t2\t3',
  'Ana Maria\t2\t2',
  'Ana Maria\t0\t1',
  '',
].join('\n');

describe('Romanian first names from Wikidata bearer counts (BJ-408)', () => {
  it('parses the counts, keeping the largest count per label', () => {
    expect(parseBearerCounts(TSV)).toEqual([
      { name: 'Andrei', born1985: 194, born1975: 231 },
      { name: 'Júnior', born1985: 1, born1975: 1 },
      { name: 'Ilinca', born1985: 1, born1975: 2 },
      { name: 'Алёна', born1985: 2, born1975: 3 },
      { name: 'Ana Maria', born1985: 2, born1975: 2 },
    ]);
  });

  it('rejects a malformed row', () => {
    expect(() => parseBearerCounts('name\tborn_1985\tborn_1975\nAna\tx\t1')).toThrow(/line 2/);
    expect(() => parseBearerCounts('Ana\t1')).toThrow(/line 1/);
  });

  it('keeps Latin-script names with at least the minimum number of bearers', () => {
    expect(MIN_BEARERS).toBe(2);
    expect(namesFromCounts(TSV)).toEqual(['Ana Maria', 'Andrei', 'Ilinca']);
    expect(namesFromCounts(TSV, 3)).toEqual(['Andrei']);
  });

  it('renders the seed list with its header', () => {
    expect(renderNameList(['Ana', 'Ion'], ['# head'])).toBe('# head\nAna\nIon\n');
  });

  describe('shipped lists', () => {
    const dir = join(__dirname, '../seed/ro');
    const read = (file: string): string => readFileSync(join(dir, file), 'utf8');
    const counts = read('prenume-wikidata.counts.tsv');
    const list = read('prenume-wikidata.txt');

    it('the Wikidata list is exactly the names that pass the minimum count', () => {
      expect(parseSeedList(list)).toEqual(namesFromCounts(counts));
    });

    it('drops names with a single bearer such as Júnior, Collins and Lee', () => {
      const names = parseSeedList(list);
      for (const name of ['Júnior', 'Collins', 'Lee', 'Ciornei', 'Cadolar']) {
        expect(names).not.toContain(name);
      }
      expect(names).toContain('Andrei');
    });

    it('records both Wikidata queries and the rule', () => {
      const header = counts.split('\n').filter((l) => l.startsWith('#'));
      const queries = header.filter((l) => l.includes('FILTER(YEAR(?b) >='));
      expect(queries.map((l) => /\d{4}/.exec(l)?.[0])).toEqual(['1985', '1975']);
      expect(header.join('\n')).toContain(`>= ${MIN_BEARERS}`);
    });

    it('the hand-added names have their own recorded source', () => {
      const meta = JSON.parse(read('prenume.meta.json')) as { source: string; licence: string };
      expect(meta.licence).toBe('CC0-1.0');
      expect(meta.source).toMatch(/hand/i);
      const docs = readFileSync(join(__dirname, '../../docs/LICENSES.md'), 'utf8');
      expect(docs).toContain(meta.source);
    });
  });
});
