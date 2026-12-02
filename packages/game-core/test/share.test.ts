import vectors from '../test-vectors/share.json';
import fixture from './fixtures/language-xx.json';
import {
  buildShareText,
  formatShareDate,
  parseLanguageDefinition,
  SHARE_TITLE,
  shareSquare,
  type ShareInput,
} from '../src';

describe('share vectors', () => {
  const lang = vectors.language as 'sv';
  it.each(vectors.cases.map((c) => [c.name, c.input, c.expected] as const))(
    '%s',
    (_name, input, expected) => {
      expect(buildShareText(input as ShareInput, lang)).toBe(expected);
    },
  );
});

describe('buildShareText', () => {
  it('never contains answers or nicknames: only title, date, letter, numbers and squares', () => {
    const text = buildShareText(
      { date: new Date('2026-12-01T12:00:00Z'), letter: 'Ö', points: [10, 5, 0, 15, 7] },
      'sv',
    );
    expect(text).toBe('Bokstavsjakt 1 dec · Ö · 37 p 🟩🟨⬜🟩🟨');
    const rest = text.replace(SHARE_TITLE, '').replace(/[🟩🟨⬜]/gu, '');
    expect(rest).toMatch(/^ \d{1,2} [a-zåäö]+ · \p{Lu} · \d+ p ?$/u);
  });

  it('ignores extra properties such as answers if a caller passes them', () => {
    const input = {
      date: '2026-12-01',
      letter: 'Ö',
      points: [10],
      answers: ['Örebro'],
      nick: 'Saga',
    };
    const text = buildShareText(input, 'sv');
    expect(text).not.toContain('Örebro');
    expect(text).not.toContain('Saga');
  });

  it('uses the language data for month names', () => {
    const xx = parseLanguageDefinition(fixture);
    expect(buildShareText({ date: '2026-02-03', letter: 'A', points: [] }, xx)).toBe(
      'Bokstavsjakt 3 m2 · A · 0 p',
    );
  });
});

describe('shareSquare', () => {
  it.each<[number, string]>([
    [15, '🟩'],
    [10, '🟩'],
    [7, '🟨'],
    [5, '🟨'],
    [4, '🟨'],
    [0, '⬜'],
  ])('%d p → %s', (points, square) => {
    expect(shareSquare(points)).toBe(square);
  });
});

describe('formatShareDate', () => {
  it.each(['not a date', '2026-13-01', '2026-12-00', '2026-12-32'])('rejects %p', (d) => {
    expect(() => formatShareDate(d, 'sv')).toThrow(RangeError);
  });

  it('rejects an invalid Date', () => {
    expect(() => formatShareDate(new Date(Number.NaN), 'sv')).toThrow(RangeError);
  });
});
