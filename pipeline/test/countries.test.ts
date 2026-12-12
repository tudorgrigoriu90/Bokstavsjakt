import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { ALLOWED_LICENCES } from '@bokstavsjakt/content';
import { LANGUAGE_CODES, isLanguageCode } from '@bokstavsjakt/game-core';
import { BUNDLE_LANGS, pipelineCountry } from '../src/bundle';
import { SERVER_DATA_KINDS } from '../src/country';

const pipeline = join(__dirname, '..');
const repo = join(pipeline, '..');

/** Two-letter names in `dir`, without extension, that pass `keep`. */
function codesIn(dir: string, keep: (name: string) => boolean): string[] {
  return readdirSync(dir)
    .filter(keep)
    .map((name) => name.replace(/\.ts$/, ''))
    .filter((name) => /^[a-z]{2}$/.test(name))
    .sort();
}

describe('pipeline countries (BJ-425)', () => {
  it('are registry countries, in registry order', () => {
    expect(BUNDLE_LANGS.length).toBeGreaterThanOrEqual(2);
    expect(BUNDLE_LANGS.filter((lang) => !isLanguageCode(lang))).toEqual([]);
    expect([...BUNDLE_LANGS]).toEqual(
      LANGUAGE_CODES.filter((code) => (BUNDLE_LANGS as readonly string[]).includes(code)),
    );
  });

  it('match the country modules and the seed directories on disk', () => {
    const expected = [...BUNDLE_LANGS].sort();
    expect(codesIn(join(pipeline, 'src/countries'), (name) => name.endsWith('.ts'))).toEqual(
      expected,
    );
    expect(
      codesIn(join(pipeline, 'seed'), (name) =>
        statSync(join(pipeline, 'seed', name)).isDirectory(),
      ),
    ).toEqual(expected);
  });

  describe.each(BUNDLE_LANGS)('%s', (lang) => {
    const country = pipelineCountry(lang);
    const seed = (file: string): string => join(pipeline, 'seed', lang, file);

    it('names its language in English and has seed provenance', () => {
      expect(country.languageName).toMatch(/^[A-Z][a-z]+$/);
      expect(existsSync(seed('sources.json'))).toBe(true);
    });

    it('feeds every dictionary from seed lists that exist', () => {
      const lists = new Set(Object.values(country.inputs).flatMap((names) => names ?? []));
      expect(lists.size).toBeGreaterThan(0);
      expect([...lists].filter((name) => !existsSync(seed(`${name}.txt`)))).toEqual([]);
      // Dictionary ids and list names are file names and identifiers: plain ASCII, any country.
      const plain = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
      expect([...lists, ...Object.keys(country.inputs)].filter((n) => !plain.test(n))).toEqual([]);
    });

    it('uses every name list, recorded Wikidata or Wiktionary list and file list in a dictionary', () => {
      const lists = new Set(Object.values(country.inputs).flatMap((names) => names ?? []));
      // A Wiktionary list for the profanity list is read by its build, not by a dictionary.
      const wikt = (country.wiktLists ?? []).filter((l) => l.use !== 'profanity');
      const generated = [
        ...country.nameLists,
        ...country.wdLists,
        ...(country.fileLists ?? []),
        ...wikt,
      ].map((l) => l.list);
      expect(generated.filter((name) => !lists.has(name))).toEqual([]);
      expect(new Set(generated).size).toBe(generated.length);
      for (const { list } of country.nameLists) {
        expect(existsSync(seed(`${list}.counts.tsv`))).toBe(true);
      }
    });

    it('says which migrations load its other data, and they exist', () => {
      expect(Object.keys(country.serverData).sort()).toEqual([...SERVER_DATA_KINDS].sort());
      for (const kind of SERVER_DATA_KINDS) {
        const data = country.serverData[kind];
        expect(data.source).not.toBe('');
        expect(ALLOWED_LICENCES).toContain(data.licence);
        for (const file of data.migrations) {
          expect(existsSync(join(repo, 'supabase/migrations', file))).toBe(true);
        }
      }
    });

    it('imports only the country type, the query builders, the source parsers, its own helper modules and workspace packages', () => {
      const importsOf = (file: string): string[] =>
        [...readFileSync(join(pipeline, 'src/countries', file), 'utf8').matchAll(/from '([^']+)'/g)]
          .map((m) => m[1] as string)
          .filter((from) => !from.startsWith('@'));
      // Anything else (bundle, names, wdlists, …) imports the generated index: a cycle. The
      // source parsers (BJ-439) import only the country type.
      const shared = ['../country', '../queries', '../sources', '../esco', '../wiktionary-en'];
      const own = (from: string): boolean => from.startsWith(`./${lang}-`);
      expect(
        importsOf(`${lang}.ts`).filter((from) => !shared.includes(from) && !own(from)),
      ).toEqual([]);
      for (const helper of importsOf(`${lang}.ts`).filter(own)) {
        expect(importsOf(`${helper.slice(2)}.ts`).filter((from) => !shared.includes(from))).toEqual(
          [],
        );
      }
      for (const parser of ['sources', 'esco', 'wiktionary-en']) {
        const source = readFileSync(join(pipeline, 'src', `${parser}.ts`), 'utf8');
        const from = [...source.matchAll(/from '([^']+)'/g)].map((m) => m[1] as string);
        expect(from.filter((f) => f.startsWith('.') && f !== './country')).toEqual([]);
      }
    });
  });

  it('are named only in their own module: shared code has no country code in its logic', () => {
    const codes = BUNDLE_LANGS.join('|');
    // A quoted code that is not a default parameter value (`lang = 'sv'`), or a `.sv` property.
    const named = new RegExp(`(?<!(?<![=!])= )'(?:${codes})'|\\.(?:${codes})\\b`);
    const hits = readdirSync(join(pipeline, 'src'))
      .filter((name) => name.endsWith('.ts'))
      .flatMap((name) =>
        readFileSync(join(pipeline, 'src', name), 'utf8')
          .split('\n')
          .map((line, i) => ({
            at: `${name}:${i + 1}`,
            code: line.replace(/\/\/.*$|^\s*\/?\*.*$/, ''),
          }))
          .filter(({ code }) => named.test(code))
          .map(({ at }) => at),
      );
    expect(hits).toEqual([]);
  });
});
