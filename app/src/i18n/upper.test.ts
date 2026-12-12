import { initialOf, ownCapitals, upperCase } from './upper';

describe('upperCase (BJ-437)', () => {
  it('drops the Greek accents and keeps a vowel apart with a dialytika', () => {
    expect(upperCase('Άλλαξε πληκτρολόγιο', 'el-GR')).toBe('ΑΛΛΑΞΕ ΠΛΗΚΤΡΟΛΟΓΙΟ');
    expect(upperCase('τσάι', 'el-GR')).toBe('ΤΣΑΪ');
    expect(upperCase('Μάιος', 'el-GR')).toBe('ΜΑΪΟΣ');
    expect(upperCase('προϊόν', 'el-GR')).toBe('ΠΡΟΪΟΝ');
    expect(upperCase('Ἀθῆναι', 'el-GR')).toBe('ΑΘΗΝΑΙ');
    expect(upperCase('ρολόι', 'el-GR')).toBe('ΡΟΛΟΪ');
  });

  it('writes Greek capitals without accents in any locale (a Greek name in a Swedish UI)', () => {
    expect(upperCase('Άννα', 'sv-SE')).toBe('ΑΝΝΑ');
  });

  it('upper-cases other scripts in their own locale and keeps their marks', () => {
    expect(upperCase('Spela igen', 'sv-SE')).toBe('SPELA IGEN');
    expect(upperCase('Începe jocul', 'ro-RO')).toBe('ÎNCEPE JOCUL');
    expect(upperCase('Ålidhem', 'sv-SE')).toBe('ÅLIDHEM');
    expect(upperCase('café', 'en-GB')).toBe('CAFÉ');
  });
});

describe('ownCapitals (OQ-237)', () => {
  it('is true only for text with Greek letters, whose capitals textTransform gets wrong', () => {
    expect(ownCapitals('Ρυθμίσεις')).toBe(true);
    expect(ownCapitals('Kubi: Ρυθμίσεις')).toBe(true);
    expect(ownCapitals('Inställningar')).toBe(false);
    expect(ownCapitals('Setări')).toBe(false);
  });
});

describe('initialOf', () => {
  it('is the capital first letter, without tonos for a Greek name', () => {
    expect(initialOf('  Άννα')).toBe('Α');
    expect(initialOf('ηλίας')).toBe('Η');
    expect(initialOf('åsa')).toBe('Å');
    expect(initialOf('ștefan')).toBe('Ș');
    expect(initialOf('')).toBe('');
  });
});
