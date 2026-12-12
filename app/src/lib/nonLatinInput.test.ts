/**
 * BJ-425: text that is legitimately in another script (a Greek nickname or category) is kept as
 * typed, while room codes stay Latin and Greek keyboard input is refused visibly, not dropped.
 */
import { isValidCategoryName } from '@bokstavsjakt/game-core';

import { tidyCategoryName } from '@/screens/categories/customCategory';

import { filterCodeInput } from './invite';
import { cleanNickname, isValidNickname } from './nickname';

describe('non-Latin input', () => {
  it('keeps a Greek nickname as typed', () => {
    expect(cleanNickname('  Νίκος   Παπάς ')).toBe('Νίκος Παπάς');
    expect(isValidNickname('Ζωή')).toBe(true);
  });

  it('keeps a Greek custom category name as typed', () => {
    expect(tidyCategoryName(' Ελληνικά  νησιά ')).toBe('Ελληνικά νησιά');
    expect(isValidCategoryName(tidyCategoryName('Ελληνικά νησιά'))).toBe(true);
  });

  it('refuses Greek letters in a room code and says so (the Latin code stays)', () => {
    // Greek Α, Β look like Latin A, B but are other characters.
    expect(filterCodeInput('ΑΒC234')).toEqual({ code: 'C234', rejected: true });
    expect(filterCodeInput('ABC234')).toEqual({ code: 'ABC234', rejected: false });
  });
});
