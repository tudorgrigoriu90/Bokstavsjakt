import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  alphabet,
  defaultPool,
  isLanguageCode,
  isSameAnswer,
  localDateString,
  normalize,
  parseCountryDefinition,
  startsWithLetter,
  validatePool,
  type LanguageInput,
} from '../src';

/**
 * Per-country vectors (BJ-425): every `test-vectors/countries/<code>.json` runs here and in
 * `supabase/tests/countries.test.ts`, so a new country adds its file and edits no test. A file
 * with a `definition` is a test-only country; without one it is a country of the registry.
 */
const DIR = join(__dirname, '..', 'test-vectors', 'countries');

type Input =
  | { op: 'normalize'; text: string }
  | { op: 'firstLetter'; answer: string; letter: string }
  | { op: 'sameAnswer'; a: string; b: string }
  | { op: 'localDate'; at: string }
  | { op: 'validatePool'; pool: string[] };

interface VectorFile {
  language: string;
  definition?: unknown;
  alphabet: string[];
  defaultPool: string[];
  cases: { name: string; input: Input; expected: unknown }[];
}

function run(input: Input, lang: LanguageInput): unknown {
  switch (input.op) {
    case 'normalize':
      return normalize(input.text, lang);
    case 'firstLetter':
      return startsWithLetter(input.answer, input.letter, lang);
    case 'sameAnswer':
      return isSameAnswer(input.a, input.b, lang);
    case 'localDate':
      return localDateString(new Date(input.at), lang);
    case 'validatePool':
      return validatePool(input.pool, lang) === null;
  }
}

function languageOf(file: string, data: VectorFile): LanguageInput {
  if (data.definition !== undefined) return parseCountryDefinition(data.definition);
  if (!isLanguageCode(data.language)) throw new Error(`${file}: unknown country ${data.language}`);
  return data.language;
}

describe.each(readdirSync(DIR).filter((f) => f.endsWith('.json')))('countries/%s', (file) => {
  const data = JSON.parse(readFileSync(join(DIR, file), 'utf8')) as VectorFile;
  const lang = languageOf(file, data);

  it('is named by its country code', () => {
    expect(file).toBe(`${data.language}.json`);
  });

  it('has the alphabet and the default pool of the registry file', () => {
    expect(alphabet(lang)).toEqual(data.alphabet);
    expect(defaultPool(lang)).toEqual(data.defaultPool);
    expect(validatePool(data.defaultPool, lang)).toBeNull();
  });

  it.each(data.cases.map((c) => [c.name, c] as const))('%s', (_name, c) => {
    expect(run(c.input, lang)).toEqual(c.expected);
  });
});

describe('the vector runner', () => {
  it('refuses a file for a country that is neither defined in it nor in the registry', () => {
    const data = { language: 'zz', alphabet: [], defaultPool: [], cases: [] };
    expect(() => languageOf('zz.json', data)).toThrow('zz.json: unknown country zz');
  });
});
