import vectors from '../test-vectors/normalize.json';
import fixture from './fixtures/language-xx.json';
import { normalize, normalizeKeepingArticle, parseLanguageDefinition } from '../src';

describe('normalize vectors', () => {
  const lang = vectors.language as 'sv';

  it('pins at least 30 cases', () => {
    expect(vectors.cases.length).toBeGreaterThanOrEqual(30);
  });

  it.each(vectors.cases.map((c) => [c.name, c.input, c.expected] as const))(
    '%s',
    (_name, input, expected) => {
      expect(normalize(input, lang)).toBe(expected);
    },
  );
});

describe('normalize properties', () => {
  it('is idempotent on every vector', () => {
    for (const c of vectors.cases) {
      expect(normalize(normalize(c.input, 'sv'), 'sv')).toBe(c.expected);
    }
  });

  it('never alters the original text (display uses the original)', () => {
    const original = ' ¡Malmö!! ';
    normalize(original, 'sv');
    expect(original).toBe(' ¡Malmö!! ');
  });

  it('uses the language data for articles and folding', () => {
    const xx = parseLanguageDefinition(fixture);
    expect(normalize('Le Café', xx)).toBe('cafe');
    expect(normalize('en älg', xx)).toBe('en älg');
    expect(normalize('Ďas', xx)).toBe('ďas');
  });
});

describe('normalizeKeepingArticle (BJ-386)', () => {
  it('is normalize without the article step', () => {
    expect(normalizeKeepingArticle('  The  Who! ', 'sv')).toBe('the who');
    expect(normalize('  The  Who! ', 'sv')).toBe('who');
    expect(normalizeKeepingArticle('Os​lo', 'sv')).toBe('oslo');
  });
});
